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
import { Orders, type PaymentStatus } from "./Orders";

@Table({
  tableName: "payment_attempts",
  timestamps: true,
  underscored: true,
})
export class PaymentAttempts extends Model {
  @PrimaryKey
  @Column({ type: DataType.UUID, defaultValue: DataType.UUIDV4 })
  declare id: string;

  @ForeignKey(() => Orders)
  @Column({ field: "order_id", type: DataType.UUID, allowNull: false })
  declare orderId: string;

  @Column({ type: DataType.STRING(32), allowNull: false, defaultValue: "chapa" })
  declare provider: string;

  @Column({ field: "tx_ref", type: DataType.STRING(128), allowNull: false, unique: true })
  declare txRef: string;

  @Column({ field: "provider_reference", type: DataType.STRING(255), allowNull: true })
  declare providerReference: string | null;

  @Column({ type: DataType.DECIMAL(12, 2), allowNull: false })
  declare amount: string;

  @Column({ type: DataType.STRING(3), allowNull: false, defaultValue: "ETB" })
  declare currency: string;

  @Column({ type: DataType.STRING(32), allowNull: false, defaultValue: "pending" })
  declare status: PaymentStatus;

  @Column({ field: "checkout_url", type: DataType.TEXT, allowNull: true })
  declare checkoutUrl: string | null;

  @Column({ field: "failure_reason", type: DataType.TEXT, allowNull: true })
  declare failureReason: string | null;

  @Column({ field: "verified_at", type: DataType.DATE, allowNull: true })
  declare verifiedAt: Date | null;

  @CreatedAt
  @Column({ field: "created_at", type: DataType.DATE })
  declare createdAt: Date;

  @UpdatedAt
  @Column({ field: "updated_at", type: DataType.DATE })
  declare updatedAt: Date;

  @BelongsTo(() => Orders, "orderId")
  declare order?: Orders;
}
