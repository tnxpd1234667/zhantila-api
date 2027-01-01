import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { Sequelize } from "sequelize-typescript";
import { Listings } from "../../../../Infrastructure/postgres-sequelize/models/Listings";
import { ProductWholesaleTiers } from "../../../../Infrastructure/postgres-sequelize/models/ProductWholesaleTiers";
import { ReferralAttributions } from "../../../../Infrastructure/postgres-sequelize/models/ReferralAttributions";
import {
  InsufficientStockError,
  InvalidOrderTransitionError,
  MixedShopOrderError,
  PaymentProviderUnavailableError,
} from "../../errors/order.errors";
import { UnconfiguredPaymentProvider } from "../../provider/paymentProvider.types";
import type { OrdersRepository } from "../../repositories/orders.repository";
import { OrdersService } from "../../services/orders.service";

function makeOrderRow(overrides: Record<string, unknown> = {}) {
  const now = new Date("2026-12-30T10:00:00.000Z");
  return {
    id: "order-1",
    buyerId: "buyer-1",
    shopId: "shop-1",
    shop: { id: "shop-1", displayName: "Habesha Loom", ownerId: "seller-1" },
    orderStatus: "pending",
    paymentStatus: "pending",
    currency: "ETB",
    subtotalAmount: "450.00",
    totalAmount: "450.00",
    notes: null,
    cancelledAt: null,
    cancelReason: null,
    items: [
      {
        id: "item-1",
        listingId: "listing-1",
        listingTitleSnapshot: "Cotton Scarf",
        quantity: 2,
        unitPriceSnapshot: "225.00",
        appliedTierMinQuantity: null,
        lineTotal: "450.00",
      },
    ],
    paymentAttempts: [],
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeDeps() {
  const tx = {
    commit: jest.fn<() => Promise<void>>().mockResolvedValue(undefined),
    rollback: jest.fn<() => Promise<void>>().mockResolvedValue(undefined),
    afterCommit: jest.fn(),
    LOCK: {},
  };
  const sequelize = {
    transaction: jest.fn<() => Promise<typeof tx>>().mockResolvedValue(tx),
  } as unknown as Sequelize;

  const repository = {
    findById: jest.fn<OrdersRepository["findById"]>(),
    findByIdempotencyKey: jest.fn<OrdersRepository["findByIdempotencyKey"]>(),
    findByBuyer: jest.fn<OrdersRepository["findByBuyer"]>(),
    findByShop: jest.fn<OrdersRepository["findByShop"]>(),
    createOrder: jest.fn<OrdersRepository["createOrder"]>(),
    lockProductsForUpdate: jest.fn<OrdersRepository["lockProductsForUpdate"]>(),
    adjustProductStock: jest.fn<OrdersRepository["adjustProductStock"]>(),
    updateOrderStatus: jest.fn<OrdersRepository["updateOrderStatus"]>(),
    createPaymentAttempt: jest.fn<OrdersRepository["createPaymentAttempt"]>(),
    findPaymentAttemptByTxRef: jest.fn<OrdersRepository["findPaymentAttemptByTxRef"]>(),
    updatePaymentAttempt: jest.fn<OrdersRepository["updatePaymentAttempt"]>(),
  } as unknown as jest.Mocked<OrdersRepository>;

  const service = new OrdersService(
    repository,
    new UnconfiguredPaymentProvider(),
    sequelize,
  );
  return { service, repository, tx };
}

describe("OrdersService", () => {
  beforeEach(() => {
    jest.restoreAllMocks();
  });

  it("returns existing order on idempotent retry without re-deducting stock", async () => {
    const { service, repository, tx } = makeDeps();
    repository.findByIdempotencyKey.mockResolvedValue(makeOrderRow() as never);

    const order = await service.createOrder("buyer-1", {
      shop_id: "shop-1",
      idempotency_key: "key-1",
      items: [{ listing_id: "listing-1", quantity: 2 }],
    });

    expect(order.id).toBe("order-1");
    expect(repository.adjustProductStock).not.toHaveBeenCalled();
    expect(tx.commit).toHaveBeenCalledTimes(1);
  });

  it("rejects mixed-shop orders and rolls back", async () => {
    const { service, repository, tx } = makeDeps();
    repository.findByIdempotencyKey.mockResolvedValue(null);
    jest.spyOn(Listings, "findAll").mockResolvedValue([
      {
        id: "listing-1",
        shopId: "other-shop",
        displayName: "Scarf",
        listingStatus: "published",
        listingType: "product",
      },
    ] as never);

    await expect(
      service.createOrder("buyer-1", {
        shop_id: "shop-1",
        items: [{ listing_id: "listing-1", quantity: 1 }],
      }),
    ).rejects.toThrow(MixedShopOrderError);
    expect(tx.rollback).toHaveBeenCalledTimes(1);
  });

  it("rejects insufficient stock and rolls back", async () => {
    const { service, repository, tx } = makeDeps();
    jest.spyOn(Listings, "findAll").mockResolvedValue([
      {
        id: "listing-1",
        shopId: "shop-1",
        displayName: "Scarf",
        listingStatus: "published",
        listingType: "product",
      },
    ] as never);
    repository.lockProductsForUpdate.mockResolvedValue([
      {
        listingId: "listing-1",
        unitPrice: "225.00",
        stockQuantity: 1,
        minOrderQuantity: 1,
      },
    ] as never);
    jest.spyOn(ProductWholesaleTiers, "findAll").mockResolvedValue([] as never);
    jest.spyOn(ReferralAttributions, "findAll").mockResolvedValue([] as never);

    await expect(
      service.createOrder("buyer-1", {
        shop_id: "shop-1",
        items: [{ listing_id: "listing-1", quantity: 5 }],
      }),
    ).rejects.toThrow(InsufficientStockError);
    expect(repository.adjustProductStock).not.toHaveBeenCalled();
    expect(tx.rollback).toHaveBeenCalledTimes(1);
  });

  it("cancels pending order and atomically restores stock", async () => {
    const { service, repository, tx } = makeDeps();
    repository.findById.mockResolvedValue(makeOrderRow() as never);
    repository.updateOrderStatus.mockResolvedValue(
      makeOrderRow({ orderStatus: "cancelled" }) as never,
    );

    const cancelled = await service.cancelOrder("buyer-1", "order-1", "Changed mind");
    expect(cancelled.order_status).toBe("cancelled");
    expect(repository.adjustProductStock).toHaveBeenCalledWith(
      "listing-1",
      2,
      expect.anything(),
    );
    expect(tx.commit).toHaveBeenCalledTimes(1);
  });

  it("rejects invalid transition from completed to cancelled", async () => {
    const { service, repository, tx } = makeDeps();
    repository.findById.mockResolvedValue(
      makeOrderRow({ orderStatus: "completed" }) as never,
    );

    await expect(service.cancelOrder("buyer-1", "order-1")).rejects.toThrow(
      InvalidOrderTransitionError,
    );
    expect(tx.rollback).toHaveBeenCalledTimes(1);
  });

  it("fails explicitly with 503 when payment provider is unconfigured", async () => {
    const { service, repository } = makeDeps();
    repository.findById.mockResolvedValue(makeOrderRow() as never);

    await expect(service.initiatePayment("buyer-1", "order-1")).rejects.toThrow(
      PaymentProviderUnavailableError,
    );
  });
});
