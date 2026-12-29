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
import { FulfillmentTrackingEvents } from "./FulfillmentTrackingEvents";
import { Orders } from "./Orders";

export type FulfillmentStatus =
  | "pending"
  | "assigned"
  | "dispatched"
  | "in_transit"
  | "delivered"
  | "delivery_failed"
  | "returned";

@Table({
  tableName: "order_fulfillments",
  timestamps: true,
  underscored: true,
})
export class OrderFulfillments extends Model {
  @PrimaryKey
  @Column({ type: DataType.UUID, defaultValue: DataType.UUIDV4 })
  declare id: string;

  @ForeignKey(() => Orders)
  @Column({ field: "order_id", type: DataType.UUID, allowNull: false, unique: true })
  declare orderId: string;

  @Column({
    type: DataType.STRING(32),
    allowNull: false,
    defaultValue: "pending",
  })
  declare status: FulfillmentStatus;

  @Column({ field: "courier_name", type: DataType.STRING(120), allowNull: true })
  declare courierName: string | null;

  @Column({ field: "tracking_reference", type: DataType.STRING(120), allowNull: true })
  declare trackingReference: string | null;

  @Column({ field: "dispatched_at", type: DataType.DATE, allowNull: true })
  declare dispatchedAt: Date | null;

  @Column({ field: "delivered_at", type: DataType.DATE, allowNull: true })
  declare deliveredAt: Date | null;

  @CreatedAt
  @Column({ field: "created_at", type: DataType.DATE })
  declare createdAt: Date;

  @UpdatedAt
  @Column({ field: "updated_at", type: DataType.DATE })
  declare updatedAt: Date;

  @BelongsTo(() => Orders, "orderId")
  declare order?: Orders;

  @HasMany(() => FulfillmentTrackingEvents, "fulfillmentId")
  declare events?: FulfillmentTrackingEvents[];
}
