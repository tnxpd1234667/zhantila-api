import type { Optional } from "sequelize";
import {
  AllowNull,
  BelongsTo,
  Column,
  DataType,
  Default,
  ForeignKey,
  HasMany,
  Model,
  PrimaryKey,
  Table,
} from "sequelize-typescript";
import { Listings } from "./Listings";
import { ProductWholesaleTiers } from "./ProductWholesaleTiers";

export interface ProductsAttributes {
  listingId: string;
  unitPrice: string;
  stockQuantity: number;
  bulkOnly: boolean;
  minOrderQuantity: number;
}

export interface ProductsCreationAttributes
  extends Optional<
    ProductsAttributes,
    "stockQuantity" | "bulkOnly" | "minOrderQuantity"
  > {}

@Table({
  tableName: "products",
  timestamps: false,
  underscored: true,
})
export class Products
  extends Model<ProductsAttributes, ProductsCreationAttributes>
  implements ProductsAttributes
{
  @PrimaryKey
  @ForeignKey(() => Listings)
  @Column({ type: DataType.UUID, field: "listing_id" })
  declare listingId: string;

  @AllowNull(false)
  @Column({ type: DataType.DECIMAL(10, 2), field: "unit_price" })
  declare unitPrice: string;

  @AllowNull(false)
  @Default(1)
  @Column({ type: DataType.INTEGER, field: "stock_quantity" })
  declare stockQuantity: number;

  @AllowNull(false)
  @Default(false)
  @Column({ type: DataType.BOOLEAN, field: "bulk_only" })
  declare bulkOnly: boolean;

  @AllowNull(false)
  @Default(1)
  @Column({ type: DataType.INTEGER, field: "min_order_quantity" })
  declare minOrderQuantity: number;

  @BelongsTo(() => Listings, {
    foreignKey: "listingId",
    as: "listing",
  })
  declare listing?: Listings;

  @HasMany(() => ProductWholesaleTiers, {
    foreignKey: "productListingId",
    sourceKey: "listingId",
    as: "wholesaleTiers",
  })
  declare wholesaleTiers?: ProductWholesaleTiers[];
}
