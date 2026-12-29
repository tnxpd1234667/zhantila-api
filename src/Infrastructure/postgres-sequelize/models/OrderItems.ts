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
import { Listings } from "./Listings";
import { Orders } from "./Orders";

@Table({
  tableName: "order_items",
  timestamps: true,
  updatedAt: false,
  underscored: true,
})
export class OrderItems extends Model {
  @PrimaryKey
  @Column({ type: DataType.UUID, defaultValue: DataType.UUIDV4 })
  declare id: string;

  @ForeignKey(() => Orders)
  @Column({ field: "order_id", type: DataType.UUID, allowNull: false })
  declare orderId: string;

  @ForeignKey(() => Listings)
  @Column({ field: "listing_id", type: DataType.UUID, allowNull: true })
  declare listingId: string | null;

  @Column({ field: "listing_title_snapshot", type: DataType.STRING(255), allowNull: false })
  declare listingTitleSnapshot: string;

  @Column({ type: DataType.INTEGER, allowNull: false })
  declare quantity: number;

  @Column({ field: "unit_price_snapshot", type: DataType.DECIMAL(12, 2), allowNull: false })
  declare unitPriceSnapshot: string;

  @Column({ field: "applied_tier_min_quantity", type: DataType.INTEGER, allowNull: true })
  declare appliedTierMinQuantity: number | null;

  @Column({ field: "line_total", type: DataType.DECIMAL(12, 2), allowNull: false })
  declare lineTotal: string;

  @Column({ field: "reseller_terms_snapshot", type: DataType.JSONB, allowNull: true })
  declare resellerTermsSnapshot: Record<string, unknown> | null;

  @CreatedAt
  @Column({ field: "created_at", type: DataType.DATE })
  declare createdAt: Date;

  @BelongsTo(() => Orders, "orderId")
  declare order?: Orders;

  @BelongsTo(() => Listings, "listingId")
  declare listing?: Listings;
}
