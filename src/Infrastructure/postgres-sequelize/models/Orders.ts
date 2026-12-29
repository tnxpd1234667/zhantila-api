import {
  BelongsTo,
  Column,
  CreatedAt,
  DataType,
  ForeignKey,
  HasMany,
  Model,
  PrimaryKey,
  Table,
  UpdatedAt,
} from "sequelize-typescript";
import { OrderFulfillments } from "./OrderFulfillments";
import { OrderItems } from "./OrderItems";
import { PaymentAttempts } from "./PaymentAttempts";
import { ResellerCommissions } from "./ResellerCommissions";
import { ReturnRequests } from "./ReturnRequests";
import { Shops } from "./Shops";
import { Users } from "./Users";

export type OrderStatus =
  | "pending"
  | "confirmed"
  | "preparing"
  | "ready"
  | "completed"
  | "cancelled";

export type PaymentStatus =
  | "pending"
  | "confirmed"
  | "failed"
  | "cancelled"
  | "expired";

@Table({
  tableName: "orders",
  timestamps: true,
  underscored: true,
})
export class Orders extends Model {
  @PrimaryKey
  @Column({
    type: DataType.UUID,
    defaultValue: DataType.UUIDV4,
  })
  declare id: string;

  @ForeignKey(() => Users)
  @Column({ field: "buyer_id", type: DataType.UUID, allowNull: false })
  declare buyerId: string;

  @ForeignKey(() => Shops)
  @Column({ field: "shop_id", type: DataType.UUID, allowNull: false })
  declare shopId: string;

  @Column({ field: "idempotency_key", type: DataType.STRING(128), allowNull: true })
  declare idempotencyKey: string | null;

  @Column({
    field: "order_status",
    type: DataType.STRING(32),
    allowNull: false,
    defaultValue: "pending",
  })
  declare orderStatus: OrderStatus;

  @Column({
    field: "payment_status",
    type: DataType.STRING(32),
    allowNull: false,
    defaultValue: "pending",
  })
  declare paymentStatus: PaymentStatus;

  @Column({ type: DataType.STRING(3), allowNull: false, defaultValue: "ETB" })
  declare currency: string;

  @Column({ field: "subtotal_amount", type: DataType.DECIMAL(12, 2), allowNull: false })
  declare subtotalAmount: string;

  @Column({ field: "total_amount", type: DataType.DECIMAL(12, 2), allowNull: false })
  declare totalAmount: string;

  @Column({ field: "delivery_country", type: DataType.STRING(120), allowNull: true })
  declare deliveryCountry: string | null;

  @Column({ field: "delivery_state", type: DataType.STRING(120), allowNull: true })
  declare deliveryState: string | null;

  @Column({ field: "delivery_neighborhood", type: DataType.STRING(255), allowNull: true })
  declare deliveryNeighborhood: string | null;

  @Column({ field: "delivery_lat", type: DataType.DOUBLE, allowNull: true })
  declare deliveryLat: number | null;

  @Column({ field: "delivery_lng", type: DataType.DOUBLE, allowNull: true })
  declare deliveryLng: number | null;

  @Column({ field: "origin_lat", type: DataType.DOUBLE, allowNull: true })
  declare originLat: number | null;

  @Column({ field: "origin_lng", type: DataType.DOUBLE, allowNull: true })
  declare originLng: number | null;

  @Column({ field: "distance_meters", type: DataType.INTEGER, allowNull: true })
  declare distanceMeters: number | null;

  @Column({
    field: "delivery_fee",
    type: DataType.DECIMAL(12, 2),
    allowNull: false,
    defaultValue: "0.00",
  })
  declare deliveryFee: string;

  @Column({ field: "delivery_rate_snapshot", type: DataType.JSONB, allowNull: true })
  declare deliveryRateSnapshot: Record<string, unknown> | null;

  @Column({ field: "return_policy_snapshot", type: DataType.JSONB, allowNull: true })
  declare returnPolicySnapshot: Record<string, unknown> | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare notes: string | null;

  @Column({ field: "cancelled_at", type: DataType.DATE, allowNull: true })
  declare cancelledAt: Date | null;

  @Column({ field: "cancel_reason", type: DataType.TEXT, allowNull: true })
  declare cancelReason: string | null;

  @CreatedAt
  @Column({ field: "created_at", type: DataType.DATE })
  declare createdAt: Date;

  @UpdatedAt
  @Column({ field: "updated_at", type: DataType.DATE })
  declare updatedAt: Date;

  @BelongsTo(() => Users, "buyerId")
  declare buyer?: Users;

  @BelongsTo(() => Shops, "shopId")
  declare shop?: Shops;

  @HasMany(() => OrderItems, "orderId")
  declare items?: OrderItems[];

  @HasMany(() => PaymentAttempts, "orderId")
  declare paymentAttempts?: PaymentAttempts[];

  @HasMany(() => ReturnRequests, "orderId")
  declare returnRequests?: ReturnRequests[];

  @HasMany(() => ResellerCommissions, "orderId")
  declare commissions?: ResellerCommissions[];

  @HasMany(() => OrderFulfillments, "orderId")
  declare fulfillments?: OrderFulfillments[];
}
