import { randomUUID } from "node:crypto";
import type { Sequelize } from "sequelize-typescript";
import {
  createTestSequelize,
  ensureTestDatabase,
  runTestMigrations,
} from "../../../Infrastructure/postgres-sequelize/tests/database/TestDatabase";
import { ListingLikes } from "../../../Infrastructure/postgres-sequelize/models/ListingLikes";
import { ListingLocations } from "../../../Infrastructure/postgres-sequelize/models/ListingLocations";
import { ListingReviews } from "../../../Infrastructure/postgres-sequelize/models/ListingReviews";
import { Listings } from "../../../Infrastructure/postgres-sequelize/models/Listings";
import { Locations } from "../../../Infrastructure/postgres-sequelize/models/Locations";
import { Products } from "../../../Infrastructure/postgres-sequelize/models/Products";
import { ReferralAttributions } from "../../../Infrastructure/postgres-sequelize/models/ReferralAttributions";
import { ResellerCommissions } from "../../../Infrastructure/postgres-sequelize/models/ResellerCommissions";
import { ResellerPayouts } from "../../../Infrastructure/postgres-sequelize/models/ResellerPayouts";
import { ShopLocations } from "../../../Infrastructure/postgres-sequelize/models/ShopLocations";
import { Shops } from "../../../Infrastructure/postgres-sequelize/models/Shops";
import { Users } from "../../../Infrastructure/postgres-sequelize/models/Users";
import { OrdersRepository } from "../../orders/repositories/orders.repository";
import { OrdersService } from "../../orders/services/orders.service";
import { UnconfiguredPaymentProvider } from "../../orders/provider/paymentProvider.types";
import type { RoadRoutingProvider } from "../provider/roadRoutingProvider";
import { LogisticsService } from "../services/logistics.service";
import { ResellerService } from "../../reseller/services/reseller.service";

const mockRoadRouter: RoadRoutingProvider = {
  providerName: "geoapify_mock",
  async calculateRoadRoute() {
    return {
      distanceMeters: 2500,
      durationSeconds: 360,
      provider: "geoapify_mock",
      providerReference: "mock-route-1",
      calculationMethod: "road_routing",
      mode: "drive",
      quotedAt: new Date().toISOString(),
    };
  },
};

describe("M5 Finalized Rules + M2 Location Snapshots + M3 Interactions (PostgreSQL)", () => {
  let sequelize: Sequelize;
  let logistics: LogisticsService;
  let reseller: ResellerService;
  let orders: OrdersService;

  beforeAll(async () => {
    await ensureTestDatabase();
    runTestMigrations();
    sequelize = createTestSequelize();
    await sequelize.authenticate();
    logistics = new LogisticsService(sequelize, mockRoadRouter);
    reseller = new ResellerService(sequelize);
    orders = new OrdersService(
      new OrdersRepository(),
      new UnconfiguredPaymentProvider(),
      sequelize,
      { routingProvider: mockRoadRouter },
    );
  }, 30_000);

  afterAll(async () => {
    if (sequelize) await sequelize.close();
  });

  async function seedFixture() {
    const suffix = randomUUID().slice(0, 8);
    const location = await Locations.create({
      name: `Addis ${suffix}`,
      type: "city",
      parentLocationId: null,
      countryCode: "ET",
    });
    const seller = await Users.create({
      keycloakSubject: `kc-s-${suffix}`,
      email: `seller-${suffix}@test.local`,
      displayName: `Seller ${suffix}`,
      locationId: location.id,
    });
    const buyer = await Users.create({
      keycloakSubject: `kc-b-${suffix}`,
      email: `buyer-${suffix}@test.local`,
      displayName: `Buyer ${suffix}`,
      locationId: location.id,
    });
    const sharer1 = await Users.create({
      keycloakSubject: `kc-r1-${suffix}`,
      email: `r1-${suffix}@test.local`,
      displayName: `Reseller First ${suffix}`,
      locationId: location.id,
    });
    const sharer2 = await Users.create({
      keycloakSubject: `kc-r2-${suffix}`,
      email: `r2-${suffix}@test.local`,
      displayName: `Reseller Second ${suffix}`,
      locationId: location.id,
    });
    const shop = await Shops.create({
      ownerId: seller.id,
      displayName: `Shop ${suffix}`,
      status: "verified",
    });
    const listing = await Listings.create({
      shopId: shop.id,
      displayName: `Product ${suffix}`,
      listingType: "product",
      listingStatus: "published",
      isResellerProgramActive: false,
      resellerCommissionPercent: null,
    });
    await Products.create({
      listingId: listing.id,
      unitPrice: "100.00",
      stockQuantity: 10,
      minOrderQuantity: 1,
    });

    return { seller, buyer, sharer1, sharer2, location, shop, listing };
  }

  it("uses actual road distance, detects stale quote changes, snapshots order terms & blocks cancelled fulfillment", async () => {
    const { seller, buyer, location, shop, listing } = await seedFixture();

    await ShopLocations.create({
      shopId: shop.id,
      locationId: location.id,
      provider: "geoapify",
      providerPlaceId: `gp-origin-${randomUUID().slice(0, 8)}`,
      latitude: 9.0,
      longitude: 38.75,
    });

    await logistics.upsertDeliveryPricingSettings(seller.id, {
      rate_per_meter: "0.01",
      currency: "ETB",
      active: true,
      policy_version: 1,
    });
    await logistics.upsertReturnPolicySettings(seller.id, {
      policy_type: "penalty_return",
      penalty_amount: "10.00",
      currency: "ETB",
      active: true,
      policy_version: 1,
    });

    const quote = await logistics.quoteDelivery({
      origin_lat: 9.0,
      origin_lng: 38.75,
      delivery_lat: 9.01,
      delivery_lng: 38.75,
    });
    expect(quote.calculation_method).toBe("road_routing");
    expect(quote.distance_meters).toBe(2500);
    expect(quote.delivery_fee).toBe("25.00");

    // Stale expected_delivery_fee rejected with 409 DELIVERY_QUOTE_CHANGED
    await expect(
      orders.createOrder(buyer.id, {
        shop_id: shop.id,
        idempotency_key: `stale-${randomUUID()}`,
        items: [{ listing_id: listing.id, quantity: 1 }],
        origin_lat: 9.0,
        origin_lng: 38.75,
        delivery_address: {
          country: "Ethiopia",
          state: "Addis Ababa",
          neighborhood: "Bole",
          latitude: 9.01,
          longitude: 38.75,
        },
        expected_delivery_fee: "10.00",
      }),
    ).rejects.toMatchObject({ statusCode: 409, code: "DELIVERY_QUOTE_CHANGED" });

    const created = await orders.createOrder(buyer.id, {
      shop_id: shop.id,
      idempotency_key: `log-${randomUUID()}`,
      items: [{ listing_id: listing.id, quantity: 2 }],
      origin_lat: 9.0,
      origin_lng: 38.75,
      delivery_address: {
        country: "Ethiopia",
        state: "Addis Ababa",
        neighborhood: "Bole",
        latitude: 9.01,
        longitude: 38.75,
      },
      expected_delivery_fee: "25.00",
      expected_policy_version: 1,
    });

    expect(created.delivery_fee).toBe("25.00");
    expect(created.distance_meters).toBe(2500);
    expect(created.total_amount).toBe("225.00");
    expect((created.delivery_rate_snapshot as any)?.calculation_method).toBe("road_routing");

    // Settings edits MUST NOT mutate historical orders
    await logistics.upsertDeliveryPricingSettings(seller.id, {
      rate_per_meter: "0.50",
      currency: "ETB",
      active: true,
      policy_version: 2,
    });
    const reloaded = await orders.getOrderById(buyer.id, created.id);
    expect(reloaded.delivery_fee).toBe("25.00");

    // Cancelled order CANNOT advance fulfillment
    await orders.cancelOrder(buyer.id, created.id, "Changed mind");
    await expect(
      logistics.updateFulfillment(seller.id, created.id, {
        status: "dispatched",
        courier_name: "Rider",
      }),
    ).rejects.toMatchObject({ statusCode: 409, code: "ORDER_CANCELLED" });
  });

  it("enforces concurrent first-click attribution, immutable order-time commission snapshot & return deduction", async () => {
    const { seller, buyer, sharer1, sharer2, shop, listing } = await seedFixture();

    await logistics.upsertReturnPolicySettings(seller.id, {
      policy_type: "free_return",
      currency: "ETB",
      active: true,
      policy_version: 1,
    });

    await reseller.updateListingCommission(seller.id, listing.id, {
      is_reseller_program_active: true,
      commission_percent: "10.00",
    });

    const link1 = await reseller.createOrGetReferralLink(sharer1.id, listing.id);
    const link2 = await reseller.createOrGetReferralLink(sharer2.id, listing.id);

    // Self-referral ignored
    const selfRes = await reseller.recordAttribution(sharer1.id, link1.code);
    expect(selfRes.attributed).toBe(false);
    expect(selfRes.reason).toBe("self_referral");

    // Concurrent clicks A & B — advisory lock guarantees EXACTLY ONE active row
    await Promise.all([
      reseller.recordAttribution(buyer.id, link1.code),
      reseller.recordAttribution(buyer.id, link2.code),
    ]);
    const activeCount = await ReferralAttributions.count({
      where: { listingId: listing.id, buyerUserId: buyer.id, consumedByOrderId: null },
    });
    expect(activeCount).toBe(1);

    const winner = await ReferralAttributions.findOne({
      where: { listingId: listing.id, buyerUserId: buyer.id, consumedByOrderId: null },
    });

    const order = await orders.createOrder(buyer.id, {
      shop_id: shop.id,
      idempotency_key: `res-${randomUUID()}`,
      items: [{ listing_id: listing.id, quantity: 1 }],
    });

    // Mutate listing commission rate AFTER order creation — earned commission MUST stay 10.00!
    await reseller.updateListingCommission(seller.id, listing.id, {
      is_reseller_program_active: true,
      commission_percent: "25.00",
    });

    await reseller.accrueCommissionsForOrder(order.id);
    await reseller.accrueCommissionsForOrder(order.id); // idempotent

    const commissions = await ResellerCommissions.findAll({ where: { orderId: order.id } });
    expect(commissions.length).toBe(1);
    expect(commissions[0].resellerUserId).toBe(winner!.resellerUserId);
    expect(String(commissions[0].commissionPercentSnapshot)).toBe("10.00");
    expect(String(commissions[0].commissionAmount)).toBe("10.00");

    const payouts = await ResellerPayouts.findAll({ where: { commissionId: commissions[0].id } });
    expect(payouts.length).toBe(1);
    expect(payouts[0].status).toBe("pending_provider");

    // Return deducts exact 10.00 commission from 100.00 order => 90.00 refund
    const ret = await logistics.createReturnRequest(buyer.id, order.id, {
      reason: "Defective unit",
    });
    expect(ret.reseller_commission_deducted).toBe("10.00");
    expect(ret.refund_amount).toBe("90.00");
  });

  it("persists M2 Geoapify snapshots alongside legacy UUIDs and keeps M3 likes separate from ratings", async () => {
    const { buyer, location, shop, listing } = await seedFixture();

    const shopLoc = await ShopLocations.create({
      shopId: shop.id,
      locationId: location.id,
      provider: "geoapify",
      providerPlaceId: "gp-place-123",
      formattedAddress: "Bole, Addis Ababa, Ethiopia",
      city: "Addis Ababa",
      country: "Ethiopia",
      countryCode: "ET",
      latitude: 8.99,
      longitude: 38.78,
    });
    expect(shopLoc.locationId).toBe(location.id);
    expect(shopLoc.providerPlaceId).toBe("gp-place-123");

    const listingLoc = await ListingLocations.create({
      listingId: listing.id,
      locationId: location.id,
      provider: "geoapify",
      providerPlaceId: "gp-place-456",
    });
    expect(listingLoc.providerPlaceId).toBe("gp-place-456");

    await ListingLikes.findOrCreate({
      where: { userId: buyer.id, listingId: listing.id },
      defaults: { userId: buyer.id, listingId: listing.id, likedAt: new Date() },
    });
    expect(await ListingReviews.count({ where: { listingId: listing.id } })).toBe(0);

    await ListingReviews.create({
      userId: buyer.id,
      listingId: listing.id,
      rating: 4,
      comment: "Good quality",
      reviewedAt: new Date(),
    });
    expect(
      (await ListingReviews.findOne({ where: { userId: buyer.id, listingId: listing.id } }))?.rating,
    ).toBe(4);
  });
});
