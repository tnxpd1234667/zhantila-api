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
import { ResellerCommissions } from "../../../Infrastructure/postgres-sequelize/models/ResellerCommissions";
import { ResellerPayouts } from "../../../Infrastructure/postgres-sequelize/models/ResellerPayouts";
import { ShopLocations } from "../../../Infrastructure/postgres-sequelize/models/ShopLocations";
import { Shops } from "../../../Infrastructure/postgres-sequelize/models/Shops";
import { Users } from "../../../Infrastructure/postgres-sequelize/models/Users";
import { OrdersRepository } from "../../orders/repositories/orders.repository";
import { OrdersService } from "../../orders/services/orders.service";
import { UnconfiguredPaymentProvider } from "../../orders/provider/paymentProvider.types";
import { LogisticsService } from "../services/logistics.service";
import { ResellerService } from "../../reseller/services/reseller.service";

describe("M5 Logistics & Reseller + M2 Location Snapshots + M3 Interactions (PostgreSQL)", () => {
  let sequelize: Sequelize;
  let logistics: LogisticsService;
  let reseller: ResellerService;
  let orders: OrdersService;

  beforeAll(async () => {
    await ensureTestDatabase();
    runTestMigrations();
    sequelize = createTestSequelize();
    await sequelize.authenticate();
    logistics = new LogisticsService(sequelize);
    reseller = new ResellerService(sequelize);
    orders = new OrdersService(
      new OrdersRepository(),
      new UnconfiguredPaymentProvider(),
      sequelize,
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

  it("snapshots address, distance fee & return policy; settings edits do not mutate historical orders", async () => {
    const { seller, buyer, shop, listing } = await seedFixture();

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
    });

    expect(created.delivery_address?.neighborhood).toBe("Bole");
    expect(created.distance_meters).toBeGreaterThan(1000);
    expect(Number(created.delivery_fee)).toBeGreaterThan(10);
    expect(Number(created.total_amount)).toBeCloseTo(
      Number(created.subtotal_amount) + Number(created.delivery_fee),
      2,
    );
    expect((created.return_policy_snapshot as any)?.policy_type).toBe("penalty_return");

    // Mutate platform settings — historical order MUST remain unchanged
    await logistics.upsertDeliveryPricingSettings(seller.id, {
      rate_per_meter: "0.50",
      currency: "ETB",
      active: true,
      policy_version: 2,
    });
    await logistics.upsertReturnPolicySettings(seller.id, {
      policy_type: "no_return",
      currency: "ETB",
      active: true,
      policy_version: 2,
    });

    const reloaded = await orders.getOrderById(buyer.id, created.id);
    expect(reloaded.delivery_fee).toBe(created.delivery_fee);
    expect((reloaded.return_policy_snapshot as any)?.policy_type).toBe("penalty_return");

    // Seller updates fulfillment with idempotent event_key
    await logistics.updateFulfillment(seller.id, created.id, {
      status: "dispatched",
      courier_name: "In-house Rider",
      event_key: "evt-dispatch-1",
    });
    const afterDup = await logistics.updateFulfillment(seller.id, created.id, {
      status: "dispatched",
      courier_name: "In-house Rider",
      event_key: "evt-dispatch-1",
    });
    expect(afterDup.events.length).toBe(1);
    expect(afterDup.status).toBe("dispatched");
  });

  it("enforces first-sharer attribution, immutable commission snapshot, duplicate guard & return deduction", async () => {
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

    const a1 = await reseller.recordAttribution(buyer.id, link1.code);
    expect(a1.attributed).toBe(true);
    const a2 = await reseller.recordAttribution(buyer.id, link2.code);
    expect(a2.attributed).toBe(false);
    expect(a2.reason).toBe("existing_active_attribution");

    const order = await orders.createOrder(buyer.id, {
      shop_id: shop.id,
      idempotency_key: `res-${randomUUID()}`,
      items: [{ listing_id: listing.id, quantity: 1 }],
    });

    // Accrue twice — must create only ONE commission & ONE pending_provider payout
    await reseller.accrueCommissionsForOrder(order.id);
    await reseller.accrueCommissionsForOrder(order.id);

    const commissions = await ResellerCommissions.findAll({ where: { orderId: order.id } });
    expect(commissions.length).toBe(1);
    expect(commissions[0].resellerUserId).toBe(sharer1.id);
    expect(String(commissions[0].commissionAmount)).toBe("10.00");

    const payouts = await ResellerPayouts.findAll({ where: { commissionId: commissions[0].id } });
    expect(payouts.length).toBe(1);
    expect(payouts[0].status).toBe("pending_provider");

    // Return request deducts exact 10.00 reseller commission from 100.00 order => 90.00 refund
    const ret = await logistics.createReturnRequest(buyer.id, order.id, {
      reason: "Wrong size delivered",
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

    // M3: binary like and explicit numeric rating live in distinct tables
    await ListingLikes.findOrCreate({
      where: { userId: buyer.id, listingId: listing.id },
      defaults: { userId: buyer.id, listingId: listing.id, likedAt: new Date() },
    });
    const reviewsCountBefore = await ListingReviews.count({ where: { listingId: listing.id } });
    expect(reviewsCountBefore).toBe(0);

    await ListingReviews.create({
      userId: buyer.id,
      listingId: listing.id,
      rating: 4,
      comment: "Good quality",
      reviewedAt: new Date(),
    });
    const review = await ListingReviews.findOne({ where: { userId: buyer.id, listingId: listing.id } });
    expect(review?.rating).toBe(4);
  });
});
