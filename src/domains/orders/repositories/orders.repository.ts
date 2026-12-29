import { Op, type Transaction, type WhereOptions } from "sequelize";
import { OrderItems } from "../../../Infrastructure/postgres-sequelize/models/OrderItems";
import {
  Orders,
  type OrderStatus,
  type PaymentStatus,
} from "../../../Infrastructure/postgres-sequelize/models/Orders";
import { PaymentAttempts } from "../../../Infrastructure/postgres-sequelize/models/PaymentAttempts";
import { Products } from "../../../Infrastructure/postgres-sequelize/models/Products";
import { Shops } from "../../../Infrastructure/postgres-sequelize/models/Shops";

const orderIncludes = [
  { model: Shops, as: "shop", attributes: ["id", "displayName", "ownerId"], required: false },
  { model: OrderItems, as: "items", required: false },
  { model: PaymentAttempts, as: "paymentAttempts", required: false },
];

export interface CreateOrderDbInput {
  buyerId: string;
  shopId: string;
  idempotencyKey: string | null;
  currency: string;
  subtotalAmount: string;
  deliveryFee?: string;
  distanceMeters?: number | null;
  totalAmount: string;
  deliveryCountry?: string | null;
  deliveryState?: string | null;
  deliveryNeighborhood?: string | null;
  deliveryLat?: number | null;
  deliveryLng?: number | null;
  originLat?: number | null;
  originLng?: number | null;
  deliveryRateSnapshot?: Record<string, unknown> | null;
  returnPolicySnapshot?: Record<string, unknown> | null;
  notes: string | null;
  items: Array<{
    listingId: string;
    listingTitleSnapshot: string;
    quantity: number;
    unitPriceSnapshot: string;
    appliedTierMinQuantity: number | null;
    lineTotal: string;
    resellerTermsSnapshot?: Record<string, unknown> | null;
  }>;
}

export class OrdersRepository {
  async findById(orderId: string, transaction?: Transaction): Promise<Orders | null> {
    return Orders.findByPk(orderId, {
      include: orderIncludes,
      transaction,
    });
  }

  async findByIdempotencyKey(
    buyerId: string,
    idempotencyKey: string,
    transaction?: Transaction,
  ): Promise<Orders | null> {
    return Orders.findOne({
      where: { buyerId, idempotencyKey },
      include: orderIncludes,
      transaction,
    });
  }

  async findByBuyer(
    buyerId: string,
    params: { page: number; limit: number; orderStatus?: OrderStatus },
  ): Promise<{ rows: Orders[]; total: number }> {
    const where: WhereOptions = { buyerId };
    if (params.orderStatus) where.orderStatus = params.orderStatus;
    const { rows, count } = await Orders.findAndCountAll({
      where,
      include: orderIncludes,
      distinct: true,
      limit: params.limit,
      offset: (params.page - 1) * params.limit,
      order: [
        ["createdAt", "DESC"],
        ["id", "DESC"],
      ],
    });
    return { rows, total: count };
  }

  async findByShop(
    shopId: string,
    params: { page: number; limit: number; orderStatus?: OrderStatus },
  ): Promise<{ rows: Orders[]; total: number }> {
    const where: WhereOptions = { shopId };
    if (params.orderStatus) where.orderStatus = params.orderStatus;
    const { rows, count } = await Orders.findAndCountAll({
      where,
      include: orderIncludes,
      distinct: true,
      limit: params.limit,
      offset: (params.page - 1) * params.limit,
      order: [
        ["createdAt", "DESC"],
        ["id", "DESC"],
      ],
    });
    return { rows, total: count };
  }

  async createOrder(
    input: CreateOrderDbInput,
    transaction: Transaction,
  ): Promise<Orders> {
    const order = await Orders.create(
      {
        buyerId: input.buyerId,
        shopId: input.shopId,
        idempotencyKey: input.idempotencyKey,
        orderStatus: "pending",
        paymentStatus: "pending",
        currency: input.currency,
        subtotalAmount: input.subtotalAmount,
        deliveryFee: input.deliveryFee ?? "0.00",
        distanceMeters: input.distanceMeters ?? null,
        totalAmount: input.totalAmount,
        deliveryCountry: input.deliveryCountry ?? null,
        deliveryState: input.deliveryState ?? null,
        deliveryNeighborhood: input.deliveryNeighborhood ?? null,
        deliveryLat: input.deliveryLat ?? null,
        deliveryLng: input.deliveryLng ?? null,
        originLat: input.originLat ?? null,
        originLng: input.originLng ?? null,
        deliveryRateSnapshot: input.deliveryRateSnapshot ?? null,
        returnPolicySnapshot: input.returnPolicySnapshot ?? null,
        notes: input.notes,
      },
      { transaction },
    );

    await OrderItems.bulkCreate(
      input.items.map((item) => ({
        orderId: order.id,
        listingId: item.listingId,
        listingTitleSnapshot: item.listingTitleSnapshot,
        quantity: item.quantity,
        unitPriceSnapshot: item.unitPriceSnapshot,
        appliedTierMinQuantity: item.appliedTierMinQuantity,
        lineTotal: item.lineTotal,
        resellerTermsSnapshot: item.resellerTermsSnapshot ?? null,
      })),
      { transaction },
    );

    const hydrated = await this.findById(order.id, transaction);
    if (!hydrated) throw new Error("Created order could not be reloaded.");
    return hydrated;
  }

  async lockProductsForUpdate(
    listingIds: string[],
    transaction: Transaction,
  ): Promise<Products[]> {
    return Products.findAll({
      where: { listingId: { [Op.in]: listingIds } },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
  }

  async adjustProductStock(
    listingId: string,
    delta: number,
    transaction: Transaction,
  ): Promise<void> {
    await Products.increment(
      { stockQuantity: delta },
      { where: { listingId }, transaction },
    );
  }

  async updateOrderStatus(
    orderId: string,
    patch: {
      orderStatus?: OrderStatus;
      paymentStatus?: PaymentStatus;
      cancelledAt?: Date | null;
      cancelReason?: string | null;
    },
    transaction: Transaction,
  ): Promise<Orders | null> {
    await Orders.update(patch, { where: { id: orderId }, transaction });
    return this.findById(orderId, transaction);
  }

  async createPaymentAttempt(
    input: {
      orderId: string;
      provider: string;
      txRef: string;
      amount: string;
      currency: string;
      status: PaymentStatus;
      checkoutUrl: string | null;
      providerReference: string | null;
      failureReason: string | null;
    },
    transaction: Transaction,
  ): Promise<PaymentAttempts> {
    return PaymentAttempts.create(input, { transaction });
  }

  async findPaymentAttemptByTxRef(
    orderId: string,
    txRef: string,
    transaction?: Transaction,
  ): Promise<PaymentAttempts | null> {
    return PaymentAttempts.findOne({
      where: { orderId, txRef },
      transaction,
    });
  }

  async updatePaymentAttempt(
    attemptId: string,
    patch: {
      status: PaymentStatus;
      providerReference?: string | null;
      failureReason?: string | null;
      verifiedAt?: Date | null;
    },
    transaction: Transaction,
  ): Promise<void> {
    await PaymentAttempts.update(patch, { where: { id: attemptId }, transaction });
  }
}
