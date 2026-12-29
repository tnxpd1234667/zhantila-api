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
import { ResellerCommissions } from "./ResellerCommissions";
import { Users } from "./Users";

export type ResellerPayoutStatus =
  | "pending_provider"
  | "processing"
  | "paid"
  | "failed";

@Table({
  tableName: "reseller_payouts",
  timestamps: true,
  underscored: true,
})
export class ResellerPayouts extends Model {
  @PrimaryKey
  @Column({ type: DataType.UUID, defaultValue: DataType.UUIDV4 })
  declare id: string;

  @ForeignKey(() => ResellerCommissions)
  @Column({ field: "commission_id", type: DataType.UUID, allowNull: false, unique: true })
  declare commissionId: string;

  @ForeignKey(() => Users)
  @Column({ field: "reseller_user_id", type: DataType.UUID, allowNull: false })
  declare resellerUserId: string;

  @Column({ type: DataType.DECIMAL(12, 2), allowNull: false })
  declare amount: string;

  @Column({ type: DataType.STRING(3), allowNull: false, defaultValue: "ETB" })
  declare currency: string;

  @Column({
    type: DataType.STRING(64),
    allowNull: false,
    defaultValue: "unconfigured",
  })
  declare provider: string;

  @Column({ field: "provider_reference", type: DataType.STRING(128), allowNull: true })
  declare providerReference: string | null;

  @Column({
    type: DataType.STRING(32),
    allowNull: false,
    defaultValue: "pending_provider",
  })
  declare status: ResellerPayoutStatus;

  @Column({ field: "failure_reason", type: DataType.TEXT, allowNull: true })
  declare failureReason: string | null;

  @CreatedAt
  @Column({ field: "created_at", type: DataType.DATE })
  declare createdAt: Date;

  @UpdatedAt
  @Column({ field: "updated_at", type: DataType.DATE })
  declare updatedAt: Date;

  @BelongsTo(() => ResellerCommissions, "commissionId")
  declare commission?: ResellerCommissions;
}
