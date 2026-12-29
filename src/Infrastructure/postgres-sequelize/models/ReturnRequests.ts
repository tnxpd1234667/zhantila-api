import {
  BelongsTo,
  Column,
  CreatedAt,
  DataType,
  ForeignKey,
  Model,
  PrimaryKey,
  Table,
  UpdatedAt,
} from "sequelize-typescript";
import { Orders } from "./Orders";
import { Users } from "./Users";

export type ReturnPolicyType = "free_return" | "no_return" | "penalty_return";
export type ReturnRequestStatus =
  | "requested"
  | "approved"
  | "rejected"
  | "refund_pending"
  | "refunded";

@Table({
  tableName: "return_requests",
  timestamps: true,
  underscored: true,
})
export class ReturnRequests extends Model {
  @PrimaryKey
  @Column({ type: DataType.UUID, defaultValue: DataType.UUIDV4 })
  declare id: string;

  @ForeignKey(() => Orders)
  @Column({ field: "order_id", type: DataType.UUID, allowNull: false })
  declare orderId: string;

  @ForeignKey(() => Users)
  @Column({ field: "buyer_id", type: DataType.UUID, allowNull: false })
  declare buyerId: string;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare reason: string;

  @Column({
    type: DataType.STRING(32),
    allowNull: false,
    defaultValue: "requested",
  })
  declare status: ReturnRequestStatus;

  @Column({ field: "policy_type_snapshot", type: DataType.STRING(32), allowNull: false })
  declare policyTypeSnapshot: ReturnPolicyType;

  @Column({ field: "order_amount_snapshot", type: DataType.DECIMAL(12, 2), allowNull: false })
  declare orderAmountSnapshot: string;

  @Column({
    field: "penalty_amount",
    type: DataType.DECIMAL(12, 2),
    allowNull: false,
    defaultValue: "0.00",
  })
  declare penaltyAmount: string;

  @Column({
    field: "reseller_commission_deducted",
    type: DataType.DECIMAL(12, 2),
    allowNull: false,
    defaultValue: "0.00",
  })
  declare resellerCommissionDeducted: string;

  @Column({
    field: "refund_amount",
    type: DataType.DECIMAL(12, 2),
    allowNull: false,
    defaultValue: "0.00",
  })
  declare refundAmount: string;

  @Column({ type: DataType.STRING(3), allowNull: false, defaultValue: "ETB" })
  declare currency: string;

  @Column({ field: "resolution_note", type: DataType.TEXT, allowNull: true })
  declare resolutionNote: string | null;

  @ForeignKey(() => Users)
  @Column({ field: "resolved_by_user_id", type: DataType.UUID, allowNull: true })
  declare resolvedByUserId: string | null;

  @Column({ field: "resolved_at", type: DataType.DATE, allowNull: true })
  declare resolvedAt: Date | null;

  @CreatedAt
  @Column({ field: "created_at", type: DataType.DATE })
  declare createdAt: Date;

  @UpdatedAt
  @Column({ field: "updated_at", type: DataType.DATE })
  declare updatedAt: Date;

  @BelongsTo(() => Orders, "orderId")
  declare order?: Orders;
}
