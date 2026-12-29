import {
  BelongsTo,
  Column,
  CreatedAt,
  DataType,
  ForeignKey,
  HasOne,
  Model,
  PrimaryKey,
  Table,
  UpdatedAt,
} from "sequelize-typescript";
import { Listings } from "./Listings";
import { OrderItems } from "./OrderItems";
import { Orders } from "./Orders";
import { ResellerPayouts } from "./ResellerPayouts";
import { Users } from "./Users";

export type ResellerCommissionStatus =
  | "accrued"
  | "payout_pending"
  | "paid"
  | "reversed";

@Table({
  tableName: "reseller_commissions",
  timestamps: true,
  underscored: true,
})
export class ResellerCommissions extends Model {
  @PrimaryKey
  @Column({ type: DataType.UUID, defaultValue: DataType.UUIDV4 })
  declare id: string;

  @ForeignKey(() => Orders)
  @Column({ field: "order_id", type: DataType.UUID, allowNull: false })
  declare orderId: string;

  @ForeignKey(() => OrderItems)
  @Column({ field: "order_item_id", type: DataType.UUID, allowNull: false, unique: true })
  declare orderItemId: string;

  @ForeignKey(() => Listings)
  @Column({ field: "listing_id", type: DataType.UUID, allowNull: true })
  declare listingId: string | null;

  @ForeignKey(() => Users)
  @Column({ field: "reseller_user_id", type: DataType.UUID, allowNull: false })
  declare resellerUserId: string;

  @Column({
    field: "commission_percent_snapshot",
    type: DataType.DECIMAL(5, 2),
    allowNull: false,
  })
  declare commissionPercentSnapshot: string;

  @Column({
    field: "commission_base_amount",
    type: DataType.DECIMAL(12, 2),
    allowNull: false,
  })
  declare commissionBaseAmount: string;

  @Column({
    field: "commission_amount",
    type: DataType.DECIMAL(12, 2),
    allowNull: false,
  })
  declare commissionAmount: string;

  @Column({ type: DataType.STRING(3), allowNull: false, defaultValue: "ETB" })
  declare currency: string;

  @Column({
    type: DataType.STRING(32),
    allowNull: false,
    defaultValue: "accrued",
  })
  declare status: ResellerCommissionStatus;

  @CreatedAt
  @Column({ field: "created_at", type: DataType.DATE })
  declare createdAt: Date;

  @UpdatedAt
  @Column({ field: "updated_at", type: DataType.DATE })
  declare updatedAt: Date;

  @BelongsTo(() => Orders, "orderId")
  declare order?: Orders;

  @BelongsTo(() => OrderItems, "orderItemId")
  declare orderItem?: OrderItems;

  @HasOne(() => ResellerPayouts, "commissionId")
  declare payout?: ResellerPayouts;
}
