import { randomUUID } from "node:crypto";
import type { Sequelize } from "sequelize-typescript";
import {
  InsufficientStockError,
  InvalidOrderTransitionError,
} from "../../../../domains/orders/errors/order.errors";
import { UnconfiguredPaymentProvider } from "../../../../domains/orders/provider/paymentProvider.types";
import { OrdersRepository } from "../../../../domains/orders/repositories/orders.repository";
import { OrdersService } from "../../../../domains/orders/services/orders.service";
import {
  Listings,
  Locations,
  Orders,
  Products,
  ProductWholesaleTiers,
  Shops,
  Users,
} from "../../models";
import {
  createTestSequelize,
  ensureTestDatabase,
  runTestMigrations,
} from "./TestDatabase";

describe("Orders isolated PostgreSQL integration", () => {
  let sequelize: Sequelize;
  let service: OrdersService;
  let buyerId: string;
  let sellerId: string;
  let shopId: string;
  let listingId: string;

  beforeAll(async () => {
    await ensureTestDatabase();
    runTestMigrations();
    sequelize = createTestSequelize();
    await sequelize.authenticate();
    service = new OrdersService(
      new OrdersRepository(),
      new UnconfiguredPaymentProvider(),
      sequelize,
    );
  }, 30_000);

  beforeEach(async () => {
    await sequelize.query(
      "TRUNCATE TABLE payment_attempts, order_items, orders, product_wholesale_tiers, products, listings, shops, users, locations RESTART IDENTITY CASCADE",
    );

    const loc = await Locations.create({
      name: "Addis Ababa",
      type: "city",
      countryCode: "ET",
    });
    const seller = await Users.create({
      keycloakSubject: `kc-seller-${randomUUID()}`,
      email: `seller-${randomUUID()}@test.local`,
      displayName: "Seller",
      refCode: `S${randomUUID().slice(0, 8)}`,
      locationId: loc.id,
    });
    const buyer = await Users.create({
      keycloakSubject: `kc-buyer-${randomUUID()}`,
      email: `buyer-${randomUUID()}@test.local`,
      displayName: "Buyer",
      refCode: `B${randomUUID().slice(0, 8)}`,
      locationId: loc.id,
    });
    const shop = await Shops.create({
      ownerId: seller.id,
      displayName: "Habesha Loom",
      status: "verified",
      isClosed: false,
    });
    const listing = await Listings.create({
      shopId: shop.id,
      displayName: "Handwoven Cotton Scarf",
      listingType: "product",
      listingStatus: "published",
      publishedAt: new Date(),
    });
    await Products.create({
      listingId: listing.id,
      unitPrice: "450.00",
      stockQuantity: 10,
      bulkOnly: false,
      minOrderQuantity: 1,
    });
    await ProductWholesaleTiers.create({
      productListingId: listing.id,
      minQuantity: 5,
      unitPrice: "400.00",
    });

    sellerId = seller.id;
    buyerId = buyer.id;
    shopId = shop.id;
    listingId = listing.id;
  });

  afterAll(async () => {
    if (sequelize) {
      await sequelize.close();
    }
  });

  it("creates order with wholesale tier snapshot, deducts stock, and preserves snapshot after product edit", async () => {
    const order = await service.createOrder(buyerId, {
      shop_id: shopId,
      idempotency_key: "idem-wholesale-1",
      items: [{ listing_id: listingId, quantity: 5 }],
    });

    expect(order.subtotal_amount).toBe("2000.00");
    expect(order.total_amount).toBe("2000.00");
    expect(order.items[0].unit_price_snapshot).toBe("400.00");
    expect(order.items[0].applied_tier_min_quantity).toBe(5);

    const productAfterOrder = await Products.findOne({ where: { listingId } });
    expect(productAfterOrder?.stockQuantity).toBe(5);

    // Edit listing title and price AFTER order creation
    await Listings.update({ displayName: "Renamed Scarf" }, { where: { id: listingId } });
    await Products.update({ unitPrice: "999.00" }, { where: { listingId } });

    const reloaded = await service.getOrderById(buyerId, order.id);
    expect(reloaded.items[0].listing_title_snapshot).toBe("Handwoven Cotton Scarf");
    expect(reloaded.items[0].unit_price_snapshot).toBe("400.00");
  });

  it("prevents duplicate order creation on repeated idempotency_key", async () => {
    const first = await service.createOrder(buyerId, {
      shop_id: shopId,
      idempotency_key: "idem-repeat",
      items: [{ listing_id: listingId, quantity: 2 }],
    });
    const second = await service.createOrder(buyerId, {
      shop_id: shopId,
      idempotency_key: "idem-repeat",
      items: [{ listing_id: listingId, quantity: 2 }],
    });

    expect(second.id).toBe(first.id);
    const count = await Orders.count({ where: { buyerId } });
    expect(count).toBe(1);
    const product = await Products.findOne({ where: { listingId } });
    expect(product?.stockQuantity).toBe(8);
  });

  it("prevents concurrent overselling using row-level LOCK.UPDATE", async () => {
    await Products.update({ stockQuantity: 3 }, { where: { listingId } });

    const results = await Promise.allSettled([
      service.createOrder(buyerId, {
        shop_id: shopId,
        idempotency_key: "race-1",
        items: [{ listing_id: listingId, quantity: 2 }],
      }),
      service.createOrder(buyerId, {
        shop_id: shopId,
        idempotency_key: "race-2",
        items: [{ listing_id: listingId, quantity: 2 }],
      }),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(
      InsufficientStockError,
    );

    const product = await Products.findOne({ where: { listingId } });
    expect(product?.stockQuantity).toBe(1);
  });

  it("restores stock on cancellation and rejects repeat cancellation", async () => {
    const order = await service.createOrder(buyerId, {
      shop_id: shopId,
      idempotency_key: "cancel-me",
      items: [{ listing_id: listingId, quantity: 4 }],
    });

    let product = await Products.findOne({ where: { listingId } });
    expect(product?.stockQuantity).toBe(6);

    const cancelled = await service.cancelOrder(buyerId, order.id, "Ordered by mistake");
    expect(cancelled.order_status).toBe("cancelled");

    product = await Products.findOne({ where: { listingId } });
    expect(product?.stockQuantity).toBe(10);

    await expect(service.cancelOrder(sellerId, order.id)).rejects.toThrow(
      InvalidOrderTransitionError,
    );
  });
});
