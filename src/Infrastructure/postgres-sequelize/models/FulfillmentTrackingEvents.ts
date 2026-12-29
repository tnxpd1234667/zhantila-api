import {
  BelongsTo,
  Column,
  CreatedAt,
  DataType,
  ForeignKey,
  Model,
  PrimaryKey,
  Table,
} from "sequelize-typescript";
import {
  OrderFulfillments,
  type FulfillmentStatus,
} from "./OrderFulfillments";
import { Users } from "./Users";

@Table({
  tableName: "fulfillment_tracking_events",
  timestamps: true,
  updatedAt: false,
  underscored: true,
})
export class FulfillmentTrackingEvents extends Model {
  @PrimaryKey
  @Column({ type: DataType.UUID, defaultValue: DataType.UUIDV4 })
  declare id: string;

  @ForeignKey(() => OrderFulfillments)
  @Column({ field: "fulfillment_id", type: DataType.UUID, allowNull: false })
  declare fulfillmentId: string;

  @Column({ type: DataType.STRING(32), allowNull: false })
  declare status: FulfillmentStatus;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare note: string | null;

  @Column({ type: DataType.DOUBLE, allowNull: true })
  declare latitude: number | null;

  @Column({ type: DataType.DOUBLE, allowNull: true })
  declare longitude: number | null;

  @ForeignKey(() => Users)
  @Column({ field: "created_by_user_id", type: DataType.UUID, allowNull: true })
  declare createdByUserId: string | null;

  @Column({ field: "event_key", type: DataType.STRING(128), allowNull: true })
  declare eventKey: string | null;

  @CreatedAt
  @Column({ field: "created_at", type: DataType.DATE })
  declare createdAt: Date;

  @BelongsTo(() => OrderFulfillments, "fulfillmentId")
  declare fulfillment?: OrderFulfillments;
}
