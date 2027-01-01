import { randomUUID } from "node:crypto";
import type { Sequelize } from "sequelize-typescript";
import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";
import { Listings } from "../../../Infrastructure/postgres-sequelize/models/Listings";
import type {
  Orders,
  OrderStatus,
} from "../../../Infrastructure/postgres-sequelize/models/Orders";
import { PlatformSettings } from "../../../Infrastructure/postgres-sequelize/models/PlatformSettings";
import { ProductWholesaleTiers } from "../../../Infrastructure/postgres-sequelize/models/ProductWholesaleTiers";
import { Shops } from "../../../Infrastructure/postgres-sequelize/models/Shops";
import {
  DELIVERY_PRICING_SETTING_KEY,
  DELIVERY_QUOTE_TTL_MS,
  RETURN_POLICY_SETTING_KEY,
} from "../../logistics/services/logistics.service";
import type {
  DeliveryPricingSettings,
  ReturnPolicySettings,
} from "../../logistics/schemas/logistics.schema";
import { calculateDeliveryFee } from "../../logistics/utils/distance";
import {
  UnconfiguredRoutingProvider,
  type RoadRoutingProvider,
} from "../../logistics/provider/roadRoutingProvider";
import { ReferralAttributions } from "../../../Infrastructure/postgres-sequelize/models/ReferralAttributions";
import { Locations } from "../../../Infrastructure/postgres-sequelize/models/Locations";
import { ShopLocations } from "../../../Infrastructure/postgres-sequelize/models/ShopLocations";
import { Op } from "sequelize";
import { ForbiddenError, UnauthorizedError } from "../../users/errors/user.errors";
import {
  InsufficientStockError,
  InvalidOrderTransitionError,
  MixedShopOrderError,
  OrderNotFoundError,
  PaymentAttemptNotFoundError,
} from "../errors/order.errors";
import type { PaymentProvider } from "../provider/paymentProvider.types";
import type { OrdersRepository } from "../repositories/orders.repository";
import type {
  CreateOrderInput,
  ListOrdersQuery,
  UpdateOrderStatusInput,
} from "../request-schemas/orders.schema";
import type { OrderDto } from "../response-schemas/orders.schema";
import { centsToDecimal, decimalToCents, resolveEffectiveUnitPrice } from "../utils/money";

const ALLOWED_ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["preparing", "cancelled"],
  preparing: ["ready", "cancelled"],
  ready: ["completed", "cancelled"],
  completed: [],
  cancelled: [],
};

function toOrderDto(order: Orders): OrderDto {
  return {
    id: order.id,
    buyer_id: order.buyerId,
    shop_id: order.shopId,
    shop_name: order.shop?.displayName ?? null,
    order_status: order.orderStatus,
    payment_status: order.paymentStatus,
    currency: order.currency,
    subtotal_amount: String(order.subtotalAmount),
    delivery_fee: String(order.deliveryFee ?? "0.00"),
    distance_meters: order.distanceMeters ?? null,
    total_amount: String(order.totalAmount),
    delivery_address:
      order.deliveryCountry ||
      order.deliveryState ||
      order.deliveryNeighborhood ||
      order.deliveryLat !== null ||
      order.deliveryLng !== null
        ? {
            country: order.deliveryCountry ?? null,
            state: order.deliveryState ?? null,
            neighborhood: order.deliveryNeighborhood ?? null,
            latitude: order.deliveryLat ?? null,
            longitude: order.deliveryLng ?? null,
          }
        : null,
    delivery_rate_snapshot: order.deliveryRateSnapshot ?? null,
    return_policy_snapshot: order.returnPolicySnapshot ?? null,
    notes: order.notes ?? null,
    cancelled_at: order.cancelledAt ?? null,
    cancel_reason: order.cancelReason ?? null,
    items: (order.items ?? []).map((item) => ({
      id: item.id,
      listing_id: item.listingId,
      listing_title_snapshot: item.listingTitleSnapshot,
      quantity: item.quantity,
      unit_price_snapshot: String(item.unitPriceSnapshot),
      applied_tier_min_quantity: item.appliedTierMinQuantity ?? null,
      line_total: String(item.lineTotal),
    })),
    payment_attempts: (order.paymentAttempts ?? []).map((a) => ({
      id: a.id,
      provider: a.provider,
      tx_ref: a.txRef,
      provider_reference: a.providerReference ?? null,
      amount: String(a.amount),
      currency: a.currency,
      status: a.status,
      checkout_url: a.checkoutUrl ?? null,
      failure_reason: a.failureReason ?? null,
      verified_at: a.verifiedAt ?? null,
      created_at: a.createdAt,
    })),
    created_at: order.createdAt,
    updated_at: order.updatedAt,
  };
}

export interface OrdersServiceHooks {
  onPaymentConfirmed?: (orderId: string, tx: any) => Promise<void>;
  routingProvider?: RoadRoutingProvider;
}

export class OrdersService {
  constructor(
    private readonly repository: OrdersRepository,
    private readonly paymentProvider: PaymentProvider,
    private readonly sequelize: Sequelize,
    private readonly hooks: OrdersServiceHooks = {},
  ) {}

  async createOrder(buyerId: string, input: CreateOrderInput): Promise<OrderDto> {
    if (!buyerId) throw new UnauthorizedError();

    // Merge duplicate listing IDs in the same request deterministically.
    const qtyByListing = new Map<string, number>();
    for (const item of input.items) {
      qtyByListing.set(
        item.listing_id,
        (qtyByListing.get(item.listing_id) ?? 0) + item.quantity,
      );
    }
    const listingIds = Array.from(qtyByListing.keys());

    // Fetch road route OUTSIDE any database transaction so slow external HTTP
    // calls never hold PostgreSQL locks open.
    let precomputedDelivery: {
      distanceMeters: number;
      deliveryFee: string;
      deliveryFeeCents: bigint;
      deliveryRateSnapshot: Record<string, unknown>;
    } | null = null;

    let resolvedOriginLat: number | null = null;
    let resolvedOriginLng: number | null = null;

    if (input.delivery_mode === "delivery" && !input.delivery_address) {
      throw new ApplicationError(
        "Delivery address is required when delivery_mode is 'delivery'.",
        { statusCode: 400, code: "DELIVERY_ADDRESS_REQUIRED" },
      );
    }

    if (input.delivery_address && input.delivery_mode !== "pickup") {
      // STRICT server-side seller origin resolution from persisted shop_locations.
      // Client-supplied origin_lat/origin_lng are ignored so delivery pricing cannot be spoofed.
      const shopLocs = await ShopLocations.findAll({
        where: { shopId: input.shop_id },
        include: [{ model: Locations, as: "location", required: false }],
        order: [["id", "ASC"]],
      });
      for (const sl of shopLocs) {
        if (sl.latitude !== null && sl.longitude !== null) {
          const lat = Number(sl.latitude);
          const lng = Number(sl.longitude);
          if (Number.isFinite(lat) && Number.isFinite(lng)) {
            resolvedOriginLat = lat;
            resolvedOriginLng = lng;
            break;
          }
        }
        if (sl.location?.latitude != null && sl.location?.longitude != null) {
          const lat = Number(sl.location.latitude);
          const lng = Number(sl.location.longitude);
          if (Number.isFinite(lat) && Number.isFinite(lng)) {
            resolvedOriginLat = lat;
            resolvedOriginLng = lng;
            break;
          }
        }
      }

      if (resolvedOriginLat === null || resolvedOriginLng === null) {
        throw new ApplicationError(
          "Shop delivery origin coordinates are missing. The seller must configure a shop location before delivery quotes can be calculated.",
          { statusCode: 422, code: "SHOP_ORIGIN_MISSING" },
        );
      }

      const deliverySettingRow = await PlatformSettings.findOne({
        where: { key: DELIVERY_PRICING_SETTING_KEY },
      });
      const deliverySetting =
        (deliverySettingRow?.value as DeliveryPricingSettings | undefined) ?? null;
      if (!deliverySetting?.active) {
        throw new ApplicationError(
          "Delivery pricing settings are not configured or inactive.",
          { statusCode: 503, code: "DELIVERY_PRICING_UNCONFIGURED" },
        );
      }

      const router = this.hooks.routingProvider ?? new UnconfiguredRoutingProvider();
      const route = await router.calculateRoadRoute(
        { lat: resolvedOriginLat, lng: resolvedOriginLng },
        {
          lat: input.delivery_address.latitude,
          lng: input.delivery_address.longitude,
        },
      );
      const fee = calculateDeliveryFee(
        route.distanceMeters,
        deliverySetting.rate_per_meter,
      );

      if (
        input.expected_delivery_fee !== undefined &&
        input.expected_delivery_fee !== fee
      ) {
        throw new ApplicationError(
          `Delivery fee changed from ${input.expected_delivery_fee} to ${fee}. Please review the updated total and resubmit.`,
          { statusCode: 409, code: "DELIVERY_QUOTE_CHANGED" },
        );
      }
      if (
        input.expected_policy_version !== undefined &&
        input.expected_policy_version !== deliverySetting.policy_version
      ) {
        throw new ApplicationError(
          `Delivery pricing policy updated to version ${deliverySetting.policy_version}. Please review the updated quote.`,
          { statusCode: 409, code: "DELIVERY_QUOTE_CHANGED" },
        );
      }

      const quotedAtMs = Date.parse(route.quotedAt);
      precomputedDelivery = {
        distanceMeters: route.distanceMeters,
        deliveryFee: fee,
        deliveryFeeCents: decimalToCents(fee),
        deliveryRateSnapshot: {
          rate_per_meter: deliverySetting.rate_per_meter,
          currency: deliverySetting.currency,
          policy_version: deliverySetting.policy_version,
          calculation_method: "road_routing",
          provider: route.provider,
          provider_reference: route.providerReference,
          mode: route.mode,
          duration_seconds: route.durationSeconds,
          quoted_at: route.quotedAt,
          expires_at: new Date(
            (Number.isFinite(quotedAtMs) ? quotedAtMs : Date.now()) +
              DELIVERY_QUOTE_TTL_MS,
          ).toISOString(),
        },
      };
    }

    const tx = await this.sequelize.transaction();
    try {
      // Idempotent retry: return existing order without double-deducting stock.
      if (input.idempotency_key) {
        const existing = await this.repository.findByIdempotencyKey(
          buyerId,
          input.idempotency_key,
          tx,
        );
        if (existing) {
          await tx.commit();
          return toOrderDto(existing);
        }
      }

      const listings = await Listings.findAll({
        where: { id: listingIds, deletedAt: null },
        transaction: tx,
      });
      if (listings.length !== listingIds.length) {
        throw new ApplicationError("One or more listings were not found.", {
          statusCode: 404,
          code: "LISTING_NOT_FOUND",
        });
      }

      for (const listing of listings) {
        if (listing.shopId !== input.shop_id) {
          throw new MixedShopOrderError();
        }
        if (listing.listingStatus !== "published") {
          throw new ApplicationError(
            `Listing "${listing.displayName}" is not available for purchase.`,
            { statusCode: 409, code: "LISTING_NOT_PURCHASABLE" },
          );
        }
        if (listing.listingType !== "product") {
          throw new ApplicationError(
            `Listing "${listing.displayName}" is not a purchasable product.`,
            { statusCode: 400, code: "LISTING_TYPE_UNSUPPORTED" },
          );
        }
      }

      // Row-level lock on products prevents concurrent overselling.
      const products = await this.repository.lockProductsForUpdate(listingIds, tx);
      const productsByListing = new Map(products.map((p) => [p.listingId, p]));

      const allTiers = await ProductWholesaleTiers.findAll({
        where: { productListingId: listingIds },
        transaction: tx,
      });
      const tiersByListing = new Map<string, ProductWholesaleTiers[]>();
      for (const t of allTiers) {
        const bucket = tiersByListing.get(t.productListingId) ?? [];
        bucket.push(t);
        tiersByListing.set(t.productListingId, bucket);
      }

      let subtotalCents = 0n;
      const lineInputs: Array<{
        listingId: string;
        listingTitleSnapshot: string;
        quantity: number;
        unitPriceSnapshot: string;
        appliedTierMinQuantity: number | null;
        lineTotal: string;
        resellerTermsSnapshot: Record<string, unknown> | null;
      }> = [];

      const snapshotTime = new Date();
      const activeAttributions = await ReferralAttributions.findAll({
        where: {
          listingId: { [Op.in]: listingIds },
          buyerUserId: buyerId,
          consumedByOrderId: null,
          expiresAt: { [Op.gt]: snapshotTime },
        },
        order: [["attributedAt", "ASC"]],
        transaction: tx,
      });
      const firstAttrByListing = new Map<string, ReferralAttributions>();
      for (const attr of activeAttributions) {
        if (!firstAttrByListing.has(attr.listingId)) {
          firstAttrByListing.set(attr.listingId, attr);
        }
      }

      for (const listing of listings) {
        const product = productsByListing.get(listing.id);
        const qty = qtyByListing.get(listing.id) ?? 0;
        if (!product) {
          throw new ApplicationError(
            `Product pricing missing for "${listing.displayName}".`,
            { statusCode: 409, code: "PRODUCT_MISSING" },
          );
        }
        if (qty < product.minOrderQuantity) {
          throw new ApplicationError(
            `Minimum order quantity for "${listing.displayName}" is ${product.minOrderQuantity}.`,
            { statusCode: 400, code: "BELOW_MIN_ORDER_QUANTITY" },
          );
        }
        if (product.stockQuantity < qty) {
          throw new InsufficientStockError(
            listing.displayName,
            product.stockQuantity,
            qty,
          );
        }

        const tiers = (tiersByListing.get(listing.id) ?? []).map((t) => ({
          minQuantity: t.minQuantity,
          unitPrice: String(t.unitPrice),
        }));
        const effective = resolveEffectiveUnitPrice(
          String(product.unitPrice),
          tiers,
          qty,
        );
        const lineTotalCents = effective.unitPriceCents * BigInt(qty);
        subtotalCents += lineTotalCents;

        const attr = firstAttrByListing.get(listing.id) ?? null;
        const resellerTermsSnapshot =
          listing.isResellerProgramActive && listing.resellerCommissionPercent
            ? {
                is_reseller_program_active: true,
                commission_percent: String(listing.resellerCommissionPercent),
                attribution_id: attr?.id ?? null,
                reseller_user_id: attr?.resellerUserId ?? null,
                captured_at: snapshotTime.toISOString(),
              }
            : {
                is_reseller_program_active: false,
                commission_percent: null,
                attribution_id: null,
                reseller_user_id: null,
                captured_at: snapshotTime.toISOString(),
              };

        lineInputs.push({
          listingId: listing.id,
          listingTitleSnapshot: listing.displayName,
          quantity: qty,
          unitPriceSnapshot: effective.unitPrice,
          appliedTierMinQuantity: effective.appliedTierMinQuantity,
          lineTotal: centsToDecimal(lineTotalCents),
          resellerTermsSnapshot,
        });

        await this.repository.adjustProductStock(listing.id, -qty, tx);
      }

      const subtotal = centsToDecimal(subtotalCents);

      // Snapshot active platform return policy at order time.
      const returnPolicyRow = await PlatformSettings.findOne({
        where: { key: RETURN_POLICY_SETTING_KEY },
        transaction: tx,
      });
      const returnPolicySetting =
        (returnPolicyRow?.value as ReturnPolicySettings | undefined) ?? null;

      const distanceMeters = precomputedDelivery?.distanceMeters ?? null;
      const deliveryFee = precomputedDelivery?.deliveryFee ?? "0.00";
      const deliveryFeeCents = precomputedDelivery?.deliveryFeeCents ?? 0n;
      const deliveryRateSnapshot =
        precomputedDelivery?.deliveryRateSnapshot ??
        (input.delivery_mode === "pickup" ? { calculation_method: "pickup" } : null);

      const totalAmount = centsToDecimal(subtotalCents + deliveryFeeCents);

      const order = await this.repository.createOrder(
        {
          buyerId,
          shopId: input.shop_id,
          idempotencyKey: input.idempotency_key ?? null,
          currency: "ETB",
          subtotalAmount: subtotal,
          deliveryFee,
          distanceMeters,
          totalAmount,
          deliveryCountry: input.delivery_address?.country ?? null,
          deliveryState: input.delivery_address?.state ?? null,
          deliveryNeighborhood: input.delivery_address?.neighborhood ?? null,
          deliveryLat: input.delivery_address?.latitude ?? null,
          deliveryLng: input.delivery_address?.longitude ?? null,
          originLat: resolvedOriginLat,
          originLng: resolvedOriginLng,
          deliveryRateSnapshot,
          returnPolicySnapshot: returnPolicySetting ? { ...returnPolicySetting } : null,
          notes: input.notes ?? null,
          items: lineInputs,
        },
        tx,
      );

      await tx.commit();
      return toOrderDto(order);
    } catch (error) {
      await tx.rollback();
      throw error;
    }
  }

  async getOrderById(actorUserId: string, orderId: string): Promise<OrderDto> {
    if (!actorUserId) throw new UnauthorizedError();
    const order = await this.repository.findById(orderId);
    if (!order) throw new OrderNotFoundError();

    const isBuyer = order.buyerId === actorUserId;
    const isSeller = order.shop?.ownerId === actorUserId;
    if (!isBuyer && !isSeller) {
      throw new ForbiddenError("You do not have access to this order.");
    }
    return toOrderDto(order);
  }

  async listBuyerOrders(buyerId: string, query: ListOrdersQuery) {
    if (!buyerId) throw new UnauthorizedError();
    const { rows, total } = await this.repository.findByBuyer(buyerId, {
      page: query.page,
      limit: query.limit,
      ...(query.order_status ? { orderStatus: query.order_status } : {}),
    });
    return {
      data: rows.map(toOrderDto),
      meta: { page: query.page, limit: query.limit, total },
    };
  }

  async listSellerOrders(actorUserId: string, shopId: string, query: ListOrdersQuery) {
    if (!actorUserId) throw new UnauthorizedError();
    const shop = await Shops.findByPk(shopId);
    if (!shop || shop.deletedAt) {
      throw new ApplicationError("Shop not found.", {
        statusCode: 404,
        code: "SHOP_NOT_FOUND",
      });
    }
    if (shop.ownerId !== actorUserId) {
      throw new ForbiddenError("Only the shop owner can view seller orders.");
    }

    const { rows, total } = await this.repository.findByShop(shopId, {
      page: query.page,
      limit: query.limit,
      ...(query.order_status ? { orderStatus: query.order_status } : {}),
    });
    return {
      data: rows.map(toOrderDto),
      meta: { page: query.page, limit: query.limit, total },
    };
  }

  async updateOrderStatus(
    actorUserId: string,
    orderId: string,
    input: UpdateOrderStatusInput,
  ): Promise<OrderDto> {
    if (!actorUserId) throw new UnauthorizedError();

    const tx = await this.sequelize.transaction();
    try {
      const order = await this.repository.findById(orderId, tx);
      if (!order) throw new OrderNotFoundError();
      if (order.shop?.ownerId !== actorUserId) {
        throw new ForbiddenError("Only the shop owner can update order status.");
      }

      const allowed = ALLOWED_ORDER_TRANSITIONS[order.orderStatus] ?? [];
      if (!allowed.includes(input.order_status)) {
        throw new InvalidOrderTransitionError(order.orderStatus, input.order_status);
      }

      if (input.order_status === "cancelled") {
        await this.restoreOrderStock(order, tx);
      }

      const updated = await this.repository.updateOrderStatus(
        orderId,
        {
          orderStatus: input.order_status,
          ...(input.order_status === "cancelled"
            ? {
                cancelledAt: new Date(),
                cancelReason: input.cancel_reason ?? null,
              }
            : {}),
        },
        tx,
      );
      await tx.commit();
      return toOrderDto(updated!);
    } catch (error) {
      await tx.rollback();
      throw error;
    }
  }

  async cancelOrder(
    actorUserId: string,
    orderId: string,
    reason?: string,
  ): Promise<OrderDto> {
    if (!actorUserId) throw new UnauthorizedError();

    const tx = await this.sequelize.transaction();
    try {
      const order = await this.repository.findById(orderId, tx);
      if (!order) throw new OrderNotFoundError();

      const isBuyer = order.buyerId === actorUserId;
      const isSeller = order.shop?.ownerId === actorUserId;
      if (!isBuyer && !isSeller) {
        throw new ForbiddenError("You do not have permission to cancel this order.");
      }

      const allowed = ALLOWED_ORDER_TRANSITIONS[order.orderStatus] ?? [];
      if (!allowed.includes("cancelled")) {
        throw new InvalidOrderTransitionError(order.orderStatus, "cancelled");
      }

      await this.restoreOrderStock(order, tx);
      const updated = await this.repository.updateOrderStatus(
        orderId,
        {
          orderStatus: "cancelled",
          cancelledAt: new Date(),
          cancelReason: reason ?? null,
        },
        tx,
      );
      await tx.commit();
      return toOrderDto(updated!);
    } catch (error) {
      await tx.rollback();
      throw error;
    }
  }

  private async restoreOrderStock(order: Orders, tx: any): Promise<void> {
    for (const item of order.items ?? []) {
      if (item.listingId) {
        await this.repository.adjustProductStock(item.listingId, item.quantity, tx);
      }
    }
  }

  async initiatePayment(
    actorUserId: string,
    orderId: string,
    returnUrl?: string,
  ): Promise<OrderDto> {
    if (!actorUserId) throw new UnauthorizedError();
    const order = await this.repository.findById(orderId);
    if (!order) throw new OrderNotFoundError();
    if (order.buyerId !== actorUserId) {
      throw new ForbiddenError("Only the buyer can initiate payment for this order.");
    }
    if (order.orderStatus === "cancelled") {
      throw new InvalidOrderTransitionError("cancelled", "payment");
    }
    if (order.paymentStatus === "confirmed") {
      return toOrderDto(order);
    }

    const txRef = `zht-${order.id.slice(0, 8)}-${randomUUID().slice(0, 8)}`;
    const init = await this.paymentProvider.initiatePayment({
      orderId: order.id,
      txRef,
      amount: String(order.totalAmount),
      currency: order.currency,
      returnUrl,
    });

    const tx = await this.sequelize.transaction();
    try {
      await this.repository.createPaymentAttempt(
        {
          orderId: order.id,
          provider: this.paymentProvider.providerName,
          txRef,
          amount: String(order.totalAmount),
          currency: order.currency,
          status: "pending",
          checkoutUrl: init.checkoutUrl,
          providerReference: init.providerReference,
          failureReason: null,
        },
        tx,
      );
      const updated = await this.repository.findById(order.id, tx);
      await tx.commit();
      return toOrderDto(updated!);
    } catch (error) {
      await tx.rollback();
      throw error;
    }
  }

  async verifyPayment(
    actorUserId: string,
    orderId: string,
    txRef: string,
  ): Promise<OrderDto> {
    if (!actorUserId) throw new UnauthorizedError();
    const order = await this.repository.findById(orderId);
    if (!order) throw new OrderNotFoundError();
    const isBuyer = order.buyerId === actorUserId;
    const isSeller = order.shop?.ownerId === actorUserId;
    if (!isBuyer && !isSeller) {
      throw new ForbiddenError("You do not have access to this order.");
    }

    const attempt = await this.repository.findPaymentAttemptByTxRef(orderId, txRef);
    if (!attempt) throw new PaymentAttemptNotFoundError();

    // Idempotent: already confirmed attempts do not re-trigger state mutations.
    if (attempt.status === "confirmed") {
      return toOrderDto(order);
    }

    const verification = await this.paymentProvider.verifyPayment(txRef);
    const tx = await this.sequelize.transaction();
    try {
      await this.repository.updatePaymentAttempt(
        attempt.id,
        {
          status: verification.status,
          providerReference: verification.providerReference,
          failureReason: verification.failureReason,
          verifiedAt: new Date(),
        },
        tx,
      );
      if (verification.status === "confirmed") {
        await this.repository.updateOrderStatus(
          orderId,
          { paymentStatus: "confirmed" },
          tx,
        );
        if (this.hooks.onPaymentConfirmed) {
          await this.hooks.onPaymentConfirmed(orderId, tx);
        }
      } else if (
        verification.status === "failed" ||
        verification.status === "expired" ||
        verification.status === "cancelled"
      ) {
        await this.repository.updateOrderStatus(
          orderId,
          { paymentStatus: verification.status },
          tx,
        );
      }
      const updated = await this.repository.findById(orderId, tx);
      await tx.commit();
      return toOrderDto(updated!);
    } catch (error) {
      await tx.rollback();
      throw error;
    }
  }
}
