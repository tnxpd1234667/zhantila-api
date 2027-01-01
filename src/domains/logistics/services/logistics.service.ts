import type { Sequelize } from "sequelize-typescript";
import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";
import { FulfillmentTrackingEvents } from "../../../Infrastructure/postgres-sequelize/models/FulfillmentTrackingEvents";
import { OrderFulfillments } from "../../../Infrastructure/postgres-sequelize/models/OrderFulfillments";
import { Orders } from "../../../Infrastructure/postgres-sequelize/models/Orders";
import { PlatformSettings } from "../../../Infrastructure/postgres-sequelize/models/PlatformSettings";
import { ResellerCommissions } from "../../../Infrastructure/postgres-sequelize/models/ResellerCommissions";
import {
  ReturnRequests,
  type ReturnPolicyType,
} from "../../../Infrastructure/postgres-sequelize/models/ReturnRequests";
import { Locations } from "../../../Infrastructure/postgres-sequelize/models/Locations";
import { ShopLocations } from "../../../Infrastructure/postgres-sequelize/models/ShopLocations";
import { Shops } from "../../../Infrastructure/postgres-sequelize/models/Shops";
import { ForbiddenError, UnauthorizedError } from "../../users/errors/user.errors";
import { centsToDecimal, decimalToCents } from "../../orders/utils/money";
import type {
  CreateReturnRequestInput,
  DeliveryPricingSettings,
  DeliveryQuoteInput,
  ResolveReturnRequestInput,
  ReturnPolicySettings,
  UpdateFulfillmentInput,
} from "../schemas/logistics.schema";
import {
  calculateDeliveryFee,
  calculateRefundBreakdown,
} from "../utils/distance";
import {
  UnconfiguredRoutingProvider,
  type RoadRoutingProvider,
} from "../provider/roadRoutingProvider";

export const DELIVERY_PRICING_SETTING_KEY = "logistics.delivery_pricing";
export const RETURN_POLICY_SETTING_KEY = "logistics.return_policy";
export const DELIVERY_QUOTE_TTL_MS = 15 * 60 * 1000;

export class LogisticsService {
  constructor(
    private readonly sequelize: Sequelize,
    private readonly routingProvider: RoadRoutingProvider = new UnconfiguredRoutingProvider(),
  ) {}

  async getDeliveryPricingSettings(): Promise<DeliveryPricingSettings | null> {
    const row = await PlatformSettings.findOne({
      where: { key: DELIVERY_PRICING_SETTING_KEY },
    });
    if (!row) return null;
    return row.value as DeliveryPricingSettings;
  }

  async upsertDeliveryPricingSettings(
    actorUserId: string,
    settings: DeliveryPricingSettings,
  ): Promise<DeliveryPricingSettings> {
    if (!actorUserId) throw new UnauthorizedError();
    const existing = await PlatformSettings.findOne({
      where: { key: DELIVERY_PRICING_SETTING_KEY },
    });
    if (existing) {
      await existing.update({
        value: settings,
        updatedByUserId: actorUserId,
      });
      return settings;
    }
    await PlatformSettings.create({
      key: DELIVERY_PRICING_SETTING_KEY,
      value: settings,
      description: "Platform-wide distance-based delivery pricing rate (per meter).",
      updatedByUserId: actorUserId,
    });
    return settings;
  }

  async getReturnPolicySettings(): Promise<ReturnPolicySettings | null> {
    const row = await PlatformSettings.findOne({
      where: { key: RETURN_POLICY_SETTING_KEY },
    });
    if (!row) return null;
    return row.value as ReturnPolicySettings;
  }

  async upsertReturnPolicySettings(
    actorUserId: string,
    settings: ReturnPolicySettings,
  ): Promise<ReturnPolicySettings> {
    if (!actorUserId) throw new UnauthorizedError();
    const existing = await PlatformSettings.findOne({
      where: { key: RETURN_POLICY_SETTING_KEY },
    });
    if (existing) {
      await existing.update({
        value: settings,
        updatedByUserId: actorUserId,
      });
      return settings;
    }
    await PlatformSettings.create({
      key: RETURN_POLICY_SETTING_KEY,
      value: settings,
      description: "Platform-wide return & refund policy configuration.",
      updatedByUserId: actorUserId,
    });
    return settings;
  }

  /**
   * Deterministic seller delivery origin resolution from persisted shop_locations.
   * Orders by id ASC so multi-location shops always select the same primary origin.
   */
  async resolveShopOrigin(shopId: string): Promise<{ lat: number; lng: number; shopLocationId: string }> {
    const shopLocs = await ShopLocations.findAll({
      where: { shopId },
      include: [{ model: Locations, as: "location", required: false }],
      order: [["id", "ASC"]],
    });

    for (const sl of shopLocs) {
      if (sl.latitude !== null && sl.longitude !== null) {
        const lat = Number(sl.latitude);
        const lng = Number(sl.longitude);
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          return { lat, lng, shopLocationId: sl.id };
        }
      }
      if (sl.location?.latitude != null && sl.location?.longitude != null) {
        const lat = Number(sl.location.latitude);
        const lng = Number(sl.location.longitude);
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          return { lat, lng, shopLocationId: sl.id };
        }
      }
    }

    throw new ApplicationError(
      "Shop delivery origin coordinates are missing. The seller must configure a shop location before delivery quotes can be calculated.",
      { statusCode: 422, code: "SHOP_ORIGIN_MISSING" },
    );
  }

  async quoteDelivery(input: DeliveryQuoteInput) {
    const settings = await this.getDeliveryPricingSettings();
    if (!settings || !settings.active) {
      throw new ApplicationError(
        "Delivery pricing settings are not configured or inactive.",
        { statusCode: 503, code: "DELIVERY_PRICING_UNCONFIGURED" },
      );
    }

    let originLat: number;
    let originLng: number;
    let originSource: "shop_location" | "explicit_legacy";

    if (input.shop_id) {
      const origin = await this.resolveShopOrigin(input.shop_id);
      originLat = origin.lat;
      originLng = origin.lng;
      originSource = "shop_location";
    } else if (input.origin_lat !== undefined && input.origin_lng !== undefined) {
      originLat = input.origin_lat;
      originLng = input.origin_lng;
      originSource = "explicit_legacy";
    } else {
      throw new ApplicationError("Provide shop_id or origin coordinates.", {
        statusCode: 400,
        code: "ORIGIN_REQUIRED",
      });
    }

    // Actual road distance from configured provider — NEVER silently fall back to Haversine.
    const route = await this.routingProvider.calculateRoadRoute(
      { lat: originLat, lng: originLng },
      { lat: input.delivery_lat, lng: input.delivery_lng },
    );
    const fee = calculateDeliveryFee(route.distanceMeters, settings.rate_per_meter);
    const quotedAtMs = Date.parse(route.quotedAt);
    const expiresAt = new Date(
      (Number.isFinite(quotedAtMs) ? quotedAtMs : Date.now()) + DELIVERY_QUOTE_TTL_MS,
    ).toISOString();

    return {
      distance_meters: route.distanceMeters,
      duration_seconds: route.durationSeconds,
      rate_per_meter: settings.rate_per_meter,
      currency: settings.currency,
      policy_version: settings.policy_version,
      delivery_fee: fee,
      calculation_method: "road_routing" as const,
      origin_source: originSource,
      provider: route.provider,
      provider_reference: route.providerReference,
      mode: route.mode,
      quoted_at: route.quotedAt,
      expires_at: expiresAt,
    };
  }

  async getFulfillment(actorUserId: string, orderId: string) {
    if (!actorUserId) throw new UnauthorizedError();
    const order = await Orders.findByPk(orderId, {
      include: [{ model: Shops, as: "shop", attributes: ["id", "ownerId"] }],
    });
    if (!order) {
      throw new ApplicationError("Order not found.", {
        statusCode: 404,
        code: "ORDER_NOT_FOUND",
      });
    }
    const isBuyer = order.buyerId === actorUserId;
    const isSeller = order.shop?.ownerId === actorUserId;
    if (!isBuyer && !isSeller) {
      throw new ForbiddenError("You do not have access to this order fulfillment.");
    }

    const fulfillment = await OrderFulfillments.findOne({
      where: { orderId },
      include: [{ model: FulfillmentTrackingEvents, as: "events" }],
      order: [[{ model: FulfillmentTrackingEvents, as: "events" }, "createdAt", "ASC"]],
    });

    if (!fulfillment) {
      return {
        order_id: orderId,
        status: "pending",
        courier_name: null,
        tracking_reference: null,
        dispatched_at: null,
        delivered_at: null,
        events: [],
      };
    }

    return {
      id: fulfillment.id,
      order_id: fulfillment.orderId,
      status: fulfillment.status,
      courier_name: fulfillment.courierName ?? null,
      tracking_reference: fulfillment.trackingReference ?? null,
      dispatched_at: fulfillment.dispatchedAt ?? null,
      delivered_at: fulfillment.deliveredAt ?? null,
      events: (fulfillment.events ?? []).map((e) => ({
        id: e.id,
        status: e.status,
        note: e.note ?? null,
        latitude: e.latitude ?? null,
        longitude: e.longitude ?? null,
        event_key: e.eventKey ?? null,
        created_at: e.createdAt,
      })),
    };
  }

  async updateFulfillment(
    actorUserId: string,
    orderId: string,
    input: UpdateFulfillmentInput,
  ) {
    if (!actorUserId) throw new UnauthorizedError();

    const tx = await this.sequelize.transaction();
    try {
      const order = await Orders.findByPk(orderId, {
        include: [{ model: Shops, as: "shop", attributes: ["id", "ownerId"] }],
        transaction: tx,
      });
      if (!order) {
        throw new ApplicationError("Order not found.", {
          statusCode: 404,
          code: "ORDER_NOT_FOUND",
        });
      }
      if (order.shop?.ownerId !== actorUserId) {
        throw new ForbiddenError("Only the shop owner can update fulfillment.");
      }
      if (order.orderStatus === "cancelled") {
        throw new ApplicationError("Cancelled orders cannot advance fulfillment.", {
          statusCode: 409,
          code: "ORDER_CANCELLED",
        });
      }

      let fulfillment = await OrderFulfillments.findOne({
        where: { orderId },
        transaction: tx,
      });
      const now = new Date();

      if (!fulfillment) {
        fulfillment = await OrderFulfillments.create(
          {
            orderId,
            status: input.status,
            courierName: input.courier_name ?? null,
            trackingReference: input.tracking_reference ?? null,
            dispatchedAt: input.status === "dispatched" ? now : null,
            deliveredAt: input.status === "delivered" ? now : null,
          },
          { transaction: tx },
        );
      } else {
        await fulfillment.update(
          {
            status: input.status,
            ...(input.courier_name !== undefined ? { courierName: input.courier_name } : {}),
            ...(input.tracking_reference !== undefined
              ? { trackingReference: input.tracking_reference }
              : {}),
            ...(input.status === "dispatched" && !fulfillment.dispatchedAt
              ? { dispatchedAt: now }
              : {}),
            ...(input.status === "delivered" && !fulfillment.deliveredAt
              ? { deliveredAt: now }
              : {}),
          },
          { transaction: tx },
        );
      }

      // Idempotent tracking event when event_key is supplied.
      let skipEvent = false;
      if (input.event_key) {
        const existingEvent = await FulfillmentTrackingEvents.findOne({
          where: { fulfillmentId: fulfillment.id, eventKey: input.event_key },
          transaction: tx,
        });
        if (existingEvent) skipEvent = true;
      }

      if (!skipEvent) {
        await FulfillmentTrackingEvents.create(
          {
            fulfillmentId: fulfillment.id,
            status: input.status,
            note: input.note ?? null,
            latitude: input.latitude ?? null,
            longitude: input.longitude ?? null,
            createdByUserId: actorUserId,
            eventKey: input.event_key ?? null,
          },
          { transaction: tx },
        );
      }

      await tx.commit();
      return this.getFulfillment(actorUserId, orderId);
    } catch (error) {
      await tx.rollback();
      throw error;
    }
  }

  async createReturnRequest(
    buyerId: string,
    orderId: string,
    input: CreateReturnRequestInput,
  ) {
    if (!buyerId) throw new UnauthorizedError();

    const tx = await this.sequelize.transaction();
    try {
      const order = await Orders.findByPk(orderId, { transaction: tx });
      if (!order) {
        throw new ApplicationError("Order not found.", {
          statusCode: 404,
          code: "ORDER_NOT_FOUND",
        });
      }
      if (order.buyerId !== buyerId) {
        throw new ForbiddenError("Only the buyer can request a return.");
      }

      const policySnapshot =
        (order.returnPolicySnapshot as ReturnPolicySettings | null) ??
        (await this.getReturnPolicySettings());

      if (!policySnapshot) {
        throw new ApplicationError(
          "Return policy is not configured for this order.",
          { statusCode: 503, code: "RETURN_POLICY_UNCONFIGURED" },
        );
      }

      // Sum exact reseller commissions on this order to deduct per CTO rule.
      const commissions = await ResellerCommissions.findAll({
        where: { orderId },
        transaction: tx,
      });
      const totalCommissionCents = commissions.reduce(
        (acc, c) => acc + decimalToCents(String(c.commissionAmount)),
        0n,
      );

      const breakdown = calculateRefundBreakdown({
        orderAmount: String(order.totalAmount),
        policyType: policySnapshot.policy_type as ReturnPolicyType,
        penaltyAmount: policySnapshot.penalty_amount ?? null,
        penaltyPercent: policySnapshot.penalty_percent ?? null,
        resellerCommissionAmount: centsToDecimal(totalCommissionCents),
      });

      if (!breakdown.allowed) {
        throw new ApplicationError(
          "This order is covered by a no-return policy.",
          { statusCode: 409, code: "RETURN_NOT_ALLOWED" },
        );
      }

      const reqRecord = await ReturnRequests.create(
        {
          orderId,
          buyerId,
          reason: input.reason,
          status: "requested",
          policyTypeSnapshot: policySnapshot.policy_type,
          orderAmountSnapshot: breakdown.orderAmount,
          penaltyAmount: breakdown.penaltyAmount,
          resellerCommissionDeducted: breakdown.resellerCommissionDeducted,
          refundAmount: breakdown.refundAmount,
          currency: order.currency,
        },
        { transaction: tx },
      );

      await tx.commit();
      return this.toReturnDto(reqRecord);
    } catch (error) {
      await tx.rollback();
      throw error;
    }
  }

  async resolveReturnRequest(
    actorUserId: string,
    returnId: string,
    input: ResolveReturnRequestInput,
  ) {
    if (!actorUserId) throw new UnauthorizedError();

    const tx = await this.sequelize.transaction();
    try {
      const record = await ReturnRequests.findByPk(returnId, {
        include: [
          {
            model: Orders,
            as: "order",
            include: [{ model: Shops, as: "shop", attributes: ["id", "ownerId"] }],
          },
        ],
        transaction: tx,
      });
      if (!record) {
        throw new ApplicationError("Return request not found.", {
          statusCode: 404,
          code: "RETURN_REQUEST_NOT_FOUND",
        });
      }
      if (record.order?.shop?.ownerId !== actorUserId) {
        throw new ForbiddenError("Only the shop owner can resolve this return request.");
      }

      await record.update(
        {
          status: input.decision,
          resolutionNote: input.resolution_note ?? null,
          resolvedByUserId: actorUserId,
          resolvedAt: new Date(),
        },
        { transaction: tx },
      );

      if (input.decision === "refunded") {
        await ResellerCommissions.update(
          { status: "reversed" },
          { where: { orderId: record.orderId }, transaction: tx },
        );
      }

      await tx.commit();
      return this.toReturnDto(record);
    } catch (error) {
      await tx.rollback();
      throw error;
    }
  }

  async listOrderReturns(actorUserId: string, orderId: string) {
    if (!actorUserId) throw new UnauthorizedError();
    const order = await Orders.findByPk(orderId, {
      include: [{ model: Shops, as: "shop", attributes: ["id", "ownerId"] }],
    });
    if (!order) {
      throw new ApplicationError("Order not found.", {
        statusCode: 404,
        code: "ORDER_NOT_FOUND",
      });
    }
    const isBuyer = order.buyerId === actorUserId;
    const isSeller = order.shop?.ownerId === actorUserId;
    if (!isBuyer && !isSeller) {
      throw new ForbiddenError("You do not have access to this order's returns.");
    }
    const rows = await ReturnRequests.findAll({
      where: { orderId },
      order: [["createdAt", "DESC"]],
    });
    return rows.map((r) => this.toReturnDto(r));
  }

  private toReturnDto(r: ReturnRequests) {
    return {
      id: r.id,
      order_id: r.orderId,
      buyer_id: r.buyerId,
      reason: r.reason,
      status: r.status,
      policy_type_snapshot: r.policyTypeSnapshot,
      order_amount_snapshot: String(r.orderAmountSnapshot),
      penalty_amount: String(r.penaltyAmount),
      reseller_commission_deducted: String(r.resellerCommissionDeducted),
      refund_amount: String(r.refundAmount),
      currency: r.currency,
      resolution_note: r.resolutionNote ?? null,
      resolved_at: r.resolvedAt ?? null,
      created_at: r.createdAt,
      updated_at: r.updatedAt,
    };
  }
}
