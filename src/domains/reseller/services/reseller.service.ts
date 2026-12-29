import { randomBytes } from "node:crypto";
import { Op, type Transaction } from "sequelize";
import type { Sequelize } from "sequelize-typescript";
import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";
import { Listings } from "../../../Infrastructure/postgres-sequelize/models/Listings";
import { OrderItems } from "../../../Infrastructure/postgres-sequelize/models/OrderItems";
import { Orders } from "../../../Infrastructure/postgres-sequelize/models/Orders";
import { ReferralAttributions } from "../../../Infrastructure/postgres-sequelize/models/ReferralAttributions";
import { ReferralLinks } from "../../../Infrastructure/postgres-sequelize/models/ReferralLinks";
import { ResellerCommissions } from "../../../Infrastructure/postgres-sequelize/models/ResellerCommissions";
import { ResellerPayouts } from "../../../Infrastructure/postgres-sequelize/models/ResellerPayouts";
import { Shops } from "../../../Infrastructure/postgres-sequelize/models/Shops";
import { ForbiddenError, UnauthorizedError } from "../../users/errors/user.errors";
import { centsToDecimal, decimalToCents } from "../../orders/utils/money";
import type { UpdateListingCommissionInput } from "../schemas/reseller.schema";

const ATTRIBUTION_WINDOW_DAYS = 30;

export function calculateCommissionAmount(baseAmount: string, percent: string): string {
  const baseCents = decimalToCents(baseAmount);
  const pctMatch = /^(\d{1,3})(?:\.(\d{1,2}))?$/.exec(percent.trim());
  if (!pctMatch) {
    throw new Error(`Invalid commission percent: "${percent}"`);
  }
  const bps = BigInt(pctMatch[1]) * 100n + BigInt((pctMatch[2] ?? "").padEnd(2, "0"));
  if (bps < 0n || bps > 10_000n) {
    throw new Error(`Commission percent out of range: "${percent}"`);
  }
  const commissionCents = (baseCents * bps + 5_000n) / 10_000n;
  return centsToDecimal(commissionCents);
}

export class ResellerService {
  constructor(private readonly sequelize: Sequelize) {}

  async updateListingCommission(
    ownerUserId: string,
    listingId: string,
    input: UpdateListingCommissionInput,
  ) {
    if (!ownerUserId) throw new UnauthorizedError();

    const listing = await Listings.findByPk(listingId, {
      include: [{ model: Shops, as: "shop", attributes: ["id", "ownerId"] }],
    });
    if (!listing || listing.deletedAt) {
      throw new ApplicationError("Listing not found.", {
        statusCode: 404,
        code: "LISTING_NOT_FOUND",
      });
    }
    if (listing.shop?.ownerId !== ownerUserId) {
      throw new ForbiddenError("Only the shop owner can configure reseller commission.");
    }

    if (input.is_reseller_program_active && (!input.commission_percent || Number(input.commission_percent) <= 0)) {
      throw new ApplicationError(
        "A positive commission_percent is required when enabling the reseller program.",
        { statusCode: 400, code: "COMMISSION_PERCENT_REQUIRED" },
      );
    }

    await listing.update({
      isResellerProgramActive: input.is_reseller_program_active,
      resellerCommissionPercent: input.is_reseller_program_active
        ? input.commission_percent ?? null
        : null,
    });

    return {
      listing_id: listing.id,
      is_reseller_program_active: listing.isResellerProgramActive,
      reseller_commission_percent: listing.resellerCommissionPercent
        ? String(listing.resellerCommissionPercent)
        : null,
    };
  }

  async createOrGetReferralLink(resellerUserId: string, listingId: string) {
    if (!resellerUserId) throw new UnauthorizedError();

    const listing = await Listings.findByPk(listingId);
    if (!listing || listing.deletedAt) {
      throw new ApplicationError("Listing not found.", {
        statusCode: 404,
        code: "LISTING_NOT_FOUND",
      });
    }
    if (!listing.isResellerProgramActive || !listing.resellerCommissionPercent) {
      throw new ApplicationError(
        "This listing is not participating in the reseller program.",
        { statusCode: 409, code: "RESELLER_PROGRAM_INACTIVE" },
      );
    }

    const existing = await ReferralLinks.findOne({
      where: { listingId, resellerUserId },
    });
    if (existing) {
      return {
        id: existing.id,
        code: existing.code,
        listing_id: existing.listingId,
        reseller_user_id: existing.resellerUserId,
        commission_percent: String(listing.resellerCommissionPercent),
        created_at: existing.createdAt,
      };
    }

    const code = `zr_${randomBytes(6).toString("base64url")}`;
    const created = await ReferralLinks.create({
      code,
      listingId,
      resellerUserId,
    });

    return {
      id: created.id,
      code: created.code,
      listing_id: created.listingId,
      reseller_user_id: created.resellerUserId,
      commission_percent: String(listing.resellerCommissionPercent),
      created_at: created.createdAt,
    };
  }

  async recordAttribution(buyerUserId: string, code: string) {
    if (!buyerUserId) throw new UnauthorizedError();

    const link = await ReferralLinks.findOne({ where: { code } });
    if (!link) {
      throw new ApplicationError("Referral link not found.", {
        statusCode: 404,
        code: "REFERRAL_LINK_NOT_FOUND",
      });
    }

    // Ignore self-referrals silently without awarding credit.
    if (link.resellerUserId === buyerUserId) {
      return { attributed: false, reason: "self_referral" as const };
    }

    const now = new Date();
    // First qualifying sharer wins within the active 30-day window.
    const existingActive = await ReferralAttributions.findOne({
      where: {
        listingId: link.listingId,
        buyerUserId,
        consumedByOrderId: null,
        expiresAt: { [Op.gt]: now },
      },
      order: [["attributedAt", "ASC"]],
    });

    if (existingActive) {
      return {
        attributed: false,
        reason: "existing_active_attribution" as const,
        attribution_id: existingActive.id,
        reseller_user_id: existingActive.resellerUserId,
        expires_at: existingActive.expiresAt,
      };
    }

    const expiresAt = new Date(now.getTime() + ATTRIBUTION_WINDOW_DAYS * 24 * 60 * 60 * 1000);
    const created = await ReferralAttributions.create({
      referralLinkId: link.id,
      listingId: link.listingId,
      buyerUserId,
      resellerUserId: link.resellerUserId,
      attributedAt: now,
      expiresAt,
      consumedByOrderId: null,
    });

    return {
      attributed: true,
      reason: "created" as const,
      attribution_id: created.id,
      reseller_user_id: created.resellerUserId,
      expires_at: created.expiresAt,
    };
  }

  /**
   * Accrues immutable commission snapshots and creates persistent payout intents
   * (`pending_provider` — never marks paid without a confirmed payout provider).
   * Safe to call repeatedly: unique `order_item_id` and `commission_id` guard duplicates.
   */
  async accrueCommissionsForOrder(orderId: string, outerTx?: Transaction) {
    const run = async (tx: Transaction) => {
      const order = await Orders.findByPk(orderId, {
        include: [{ model: OrderItems, as: "items" }],
        transaction: tx,
      });
      if (!order) return [];

      const now = new Date();
      const createdCommissions: ResellerCommissions[] = [];

      for (const item of order.items ?? []) {
        if (!item.listingId) continue;

        const existingCommission = await ResellerCommissions.findOne({
          where: { orderItemId: item.id },
          transaction: tx,
        });
        if (existingCommission) {
          createdCommissions.push(existingCommission);
          continue;
        }

        const listing = await Listings.findByPk(item.listingId, { transaction: tx });
        if (!listing || !listing.isResellerProgramActive || !listing.resellerCommissionPercent) {
          continue;
        }

        // First qualifying unconsumed attribution within 30 days.
        const attribution = await ReferralAttributions.findOne({
          where: {
            listingId: item.listingId,
            buyerUserId: order.buyerId,
            consumedByOrderId: null,
            expiresAt: { [Op.gt]: now },
          },
          order: [["attributedAt", "ASC"]],
          transaction: tx,
        });
        if (!attribution) continue;

        const percent = String(listing.resellerCommissionPercent);
        const base = String(item.lineTotal);
        const amount = calculateCommissionAmount(base, percent);

        const commission = await ResellerCommissions.create(
          {
            orderId: order.id,
            orderItemId: item.id,
            listingId: item.listingId,
            resellerUserId: attribution.resellerUserId,
            commissionPercentSnapshot: percent,
            commissionBaseAmount: base,
            commissionAmount: amount,
            currency: order.currency,
            status: "payout_pending",
          },
          { transaction: tx },
        );

        await ResellerPayouts.create(
          {
            commissionId: commission.id,
            resellerUserId: attribution.resellerUserId,
            amount,
            currency: order.currency,
            provider: "unconfigured",
            providerReference: null,
            status: "pending_provider",
            failureReason: "Automated reseller payout provider is not yet configured.",
          },
          { transaction: tx },
        );

        await attribution.update({ consumedByOrderId: order.id }, { transaction: tx });
        createdCommissions.push(commission);
      }

      return createdCommissions;
    };

    if (outerTx) return run(outerTx);

    const tx = await this.sequelize.transaction();
    try {
      const result = await run(tx);
      await tx.commit();
      return result;
    } catch (error) {
      await tx.rollback();
      throw error;
    }
  }

  async listMyReferralLinks(resellerUserId: string) {
    if (!resellerUserId) throw new UnauthorizedError();
    const rows = await ReferralLinks.findAll({
      where: { resellerUserId },
      include: [{ model: Listings, as: "listing", attributes: ["id", "displayName", "isResellerProgramActive", "resellerCommissionPercent"] }],
      order: [["createdAt", "DESC"]],
    });
    return rows.map((r) => ({
      id: r.id,
      code: r.code,
      listing_id: r.listingId,
      listing_title: r.listing?.displayName ?? null,
      is_reseller_program_active: r.listing?.isResellerProgramActive ?? false,
      commission_percent: r.listing?.resellerCommissionPercent
        ? String(r.listing.resellerCommissionPercent)
        : null,
      created_at: r.createdAt,
    }));
  }

  async listMyEarnings(resellerUserId: string) {
    if (!resellerUserId) throw new UnauthorizedError();
    const rows = await ResellerCommissions.findAll({
      where: { resellerUserId },
      include: [{ model: ResellerPayouts, as: "payout" }],
      order: [["createdAt", "DESC"]],
    });
    return rows.map((c) => ({
      id: c.id,
      order_id: c.orderId,
      order_item_id: c.orderItemId,
      listing_id: c.listingId,
      commission_percent_snapshot: String(c.commissionPercentSnapshot),
      commission_base_amount: String(c.commissionBaseAmount),
      commission_amount: String(c.commissionAmount),
      currency: c.currency,
      status: c.status,
      payout: c.payout
        ? {
            id: c.payout.id,
            status: c.payout.status,
            provider: c.payout.provider,
            provider_reference: c.payout.providerReference ?? null,
            failure_reason: c.payout.failureReason ?? null,
            amount: String(c.payout.amount),
            currency: c.payout.currency,
          }
        : null,
      created_at: c.createdAt,
    }));
  }

  async listShopCommissions(ownerUserId: string, shopId: string) {
    if (!ownerUserId) throw new UnauthorizedError();
    const shop = await Shops.findByPk(shopId);
    if (!shop || shop.deletedAt) {
      throw new ApplicationError("Shop not found.", {
        statusCode: 404,
        code: "SHOP_NOT_FOUND",
      });
    }
    if (shop.ownerId !== ownerUserId) {
      throw new ForbiddenError("Only the shop owner can view shop commissions.");
    }

    const rows = await ResellerCommissions.findAll({
      include: [
        { model: Orders, as: "order", where: { shopId }, attributes: ["id", "shopId"] },
        { model: ResellerPayouts, as: "payout" },
      ],
      order: [["createdAt", "DESC"]],
    });
    return rows.map((c) => ({
      id: c.id,
      order_id: c.orderId,
      listing_id: c.listingId,
      reseller_user_id: c.resellerUserId,
      commission_percent_snapshot: String(c.commissionPercentSnapshot),
      commission_base_amount: String(c.commissionBaseAmount),
      commission_amount: String(c.commissionAmount),
      currency: c.currency,
      status: c.status,
      payout_status: c.payout?.status ?? null,
      created_at: c.createdAt,
    }));
  }
}
