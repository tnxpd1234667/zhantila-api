import { randomUUID } from "node:crypto";
import type { Sequelize } from "sequelize-typescript";
import {
  createTestSequelize,
  ensureTestDatabase,
  runTestMigrations,
} from "../../../Infrastructure/postgres-sequelize/tests/database/TestDatabase";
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
import type { PaymentProvider } from "../../orders/provider/paymentProvider.types";
import type { RoadRoutingProvider } from "../provider/roadRoutingProvider";
import { LogisticsService } from "../services/logistics.service";
import { ResellerService } from "../../reseller/services/reseller.service";

const mockRouter: RoadRoutingProvider = {
  providerName: "geoapify_mock",
  async calculateRoadRoute() {
    return {
      distanceMeters: 3000,
      durationSeconds: 480,
      provider: "geoapify_mock",
      providerReference: "e2e-route-1",
      calculationMethod: "road_routing",
      mode: "drive",
      quotedAt: new Date().toISOString(),
    };
  },
};

function makeControllablePaymentProvider(initialStatus: "pending" | "failed" | "confirmed") {
  let current = initialStatus;
  const provider: PaymentProvider = {
    providerName: "chapa_mock",
    isConfigured: true,
    async initiatePayment(input) {
      return {
        providerReference: `ref-${input.txRef}`,
        checkoutUrl: `https://checkout.chapa.test/${input.txRef}`,
      };
    },
    async verifyPayment(txRef) {
      return {
        status: current,
        providerReference: `ref-${txRef}`,
        failureReason: current === "failed" ? "Card declined" : null,
      };
    },
  };
  return {
    provider,
    setStatus(next: "pending" | "failed" | "confirmed") {
      current = next;
    },
  };
}

describe("Full Commerce E2E Verification (Isolated PostgreSQL, Mocked Providers)", () => {
  let sequelize: Sequelize;
  let logistics: LogisticsService;
  let reseller: ResellerService;
  let orders: OrdersService;
  const payment = makeControllablePaymentProvider("pending");

  beforeAll(async () => {
    await ensureTestDatabase();
    runTestMigrations();
    sequelize = createTestSequelize();
    await sequelize.authenticate();
    logistics = new LogisticsService(sequelize, mockRouter);
    reseller = new ResellerService(sequelize);
    orders = new OrdersService(
      new OrdersRepository(),
      payment.provider,
      sequelize,
      {
        routingProvider: mockRouter,
        onPaymentConfirmed: async (orderId, tx) => {
          await reseller.accrueCommissionsForOrder(orderId, tx);
        },
      },
    );
  }, 30_000);

  afterAll(async () => {
    if (sequelize) await sequelize.close();
  });

  it("runs complete listing -> first-click -> shop-origin road quote -> payment lifecycle -> commission -> fulfillment -> return", async () => {
    const suffix = randomUUID().slice(0, 8);
    const loc = await Locations.create({
      name: `Addis ${suffix}`,
      type: "city",
      parentLocationId: null,
      countryCode: "ET",
    });
    const seller = await Users.create({
      keycloakSubject: `kc-e2e-s-${suffix}`,
      email: `e2e-s-${suffix}@test.local`,
      displayName: "E2E Seller",
      locationId: loc.id,
    });
    const buyer = await Users.create({
      keycloakSubject: `kc-e2e-b-${suffix}`,
      email: `e2e-b-${suffix}@test.local`,
      displayName: "E2E Buyer",
      locationId: loc.id,
    });
    const rA = await Users.create({
      keycloakSubject: `kc-e2e-a-${suffix}`,
      email: `e2e-a-${suffix}@test.local`,
      displayName: "Reseller A",
      locationId: loc.id,
    });
    const rB = await Users.create({
      keycloakSubject: `kc-e2e-b2-${suffix}`,
      email: `e2e-b2-${suffix}@test.local`,
      displayName: "Reseller B",
      locationId: loc.id,
    });
    const shop = await Shops.create({
      ownerId: seller.id,
      displayName: `E2E Shop ${suffix}`,
      status: "verified",
    });
    await ShopLocations.create({
      shopId: shop.id,
      locationId: loc.id,
      provider: "geoapify",
      providerPlaceId: `gp-origin-${suffix}`,
      latitude: 9.01,
      longitude: 38.76,
    });
    const listing = await Listings.create({
      shopId: shop.id,
      displayName: `E2E Product ${suffix}`,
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

    await logistics.upsertDeliveryPricingSettings(seller.id, {
      rate_per_meter: "0.01",
      currency: "ETB",
      active: true,
      policy_version: 1,
    });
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

    // 1. First-click attribution: A then B -> A wins
    const linkA = await reseller.createOrGetReferralLink(rA.id, listing.id);
    const linkB = await reseller.createOrGetReferralLink(rB.id, listing.id);
    expect((await reseller.recordAttribution(buyer.id, linkA.code)).attributed).toBe(true);
    expect((await reseller.recordAttribution(buyer.id, linkB.code)).attributed).toBe(false);

    // 2. delivery_mode=delivery without address rejected
    await expect(
      orders.createOrder(buyer.id, {
        shop_id: shop.id,
        idempotency_key: `noaddr-${randomUUID()}`,
        delivery_mode: "delivery",
        items: [{ listing_id: listing.id, quantity: 2 }],
      }),
    ).rejects.toMatchObject({ statusCode: 400, code: "DELIVERY_ADDRESS_REQUIRED" });

    // 3. Order creation resolves seller origin from persisted shop_locations automatically
    const order = await orders.createOrder(buyer.id, {
      shop_id: shop.id,
      idempotency_key: `e2e-${randomUUID()}`,
      delivery_mode: "delivery",
      delivery_address: {
        country: "Ethiopia",
        state: "Addis Ababa",
        neighborhood: "Kazanchis",
        latitude: 9.02,
        longitude: 38.77,
      },
      expected_delivery_fee: "30.00",
      expected_policy_version: 1,
      items: [{ listing_id: listing.id, quantity: 2 }],
    });
    expect(order.subtotal_amount).toBe("200.00");
    expect(order.delivery_fee).toBe("30.00");
    expect(order.total_amount).toBe("230.00");
    expect(order.distance_meters).toBe(3000);

    // Stock deducted 10 -> 8
    const afterStock = await Products.findOne({ where: { listingId: listing.id } });
    expect(afterStock?.stockQuantity).toBe(8);

    // 4. Payment pending -> 0 commissions
    payment.setStatus("pending");
    const withAttempt = await orders.initiatePayment(buyer.id, order.id);
    const txRef = withAttempt.payment_attempts[0].tx_ref;
    await orders.verifyPayment(buyer.id, order.id, txRef);
    expect(await ResellerCommissions.count({ where: { orderId: order.id } })).toBe(0);

    // 5. Payment failed -> 0 commissions
    payment.setStatus("failed");
    await orders.verifyPayment(buyer.id, order.id, txRef);
    expect(await ResellerCommissions.count({ where: { orderId: order.id } })).toBe(0);

    // 6. Payment confirmed -> EXACTLY 1 commission (for A) + 1 pending_provider payout
    payment.setStatus("confirmed");
    await orders.verifyPayment(buyer.id, order.id, txRef);
    // Repeat confirmation -> still EXACTLY 1
    await orders.verifyPayment(buyer.id, order.id, txRef);

    const comms = await ResellerCommissions.findAll({ where: { orderId: order.id } });
    expect(comms.length).toBe(1);
    expect(comms[0].resellerUserId).toBe(rA.id);
    expect(String(comms[0].commissionAmount)).toBe("20.00");

    const payouts = await ResellerPayouts.findAll({ where: { commissionId: comms[0].id } });
    expect(payouts.length).toBe(1);
    expect(payouts[0].status).toBe("pending_provider");

    // 7. Seller fulfillment updates + idempotent buyer tracking
    await logistics.updateFulfillment(seller.id, order.id, {
      status: "dispatched",
      courier_name: "Seller Rider",
      event_key: "e2e-evt-1",
    });
    const tracking = await logistics.updateFulfillment(seller.id, order.id, {
      status: "dispatched",
      courier_name: "Seller Rider",
      event_key: "e2e-evt-1",
    });
    expect(tracking.events.length).toBe(1);

    // 8. Return request deducts exact 20.00 commission from 230.00 total => 210.00 refund
    const ret = await logistics.createReturnRequest(buyer.id, order.id, {
      reason: "Damaged package",
    });
    expect(ret.reseller_commission_deducted).toBe("20.00");
    expect(ret.refund_amount).toBe("210.00");
  });
});
