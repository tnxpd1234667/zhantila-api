import type { Optional } from "sequelize";
import {
  AllowNull,
  BelongsTo,
  Column,
  DataType,
  Default,
  ForeignKey,
  Model,
  PrimaryKey,
  Table,
} from "sequelize-typescript";
import { Products } from "./Products";

export interface ProductWholesaleTiersAttributes {
  id: string;
  productListingId: string;
  minQuantity: number;
  unitPrice: string;
}

export interface ProductWholesaleTiersCreationAttributes
  extends Optional<ProductWholesaleTiersAttributes, "id"> {}

@Table({
  tableName: "product_wholesale_tiers",
  timestamps: false,
  underscored: true,
  indexes: [
    {
      name: "product_wholesale_tiers_product_listing_id_min_quantity_key",
      unique: true,
      fields: ["product_listing_id", "min_quantity"],
    },
  ],
})
export class ProductWholesaleTiers
  extends Model<
    ProductWholesaleTiersAttributes,
    ProductWholesaleTiersCreationAttributes
  >
  implements ProductWholesaleTiersAttributes
{
  @PrimaryKey
  @Default(DataType.UUIDV4)
  @Column({ type: DataType.UUID, field: "id" })
  declare id: string;

  @ForeignKey(() => Products)
  @AllowNull(false)
  @Column({ type: DataType.UUID, field: "product_listing_id" })
  declare productListingId: string;

  @AllowNull(false)
  @Column({ type: DataType.INTEGER, field: "min_quantity" })
  declare minQuantity: number;

  @AllowNull(false)
  @Column({ type: DataType.DECIMAL(10, 2), field: "unit_price" })
  declare unitPrice: string;

  @BelongsTo(() => Products, {
    foreignKey: "productListingId",
    targetKey: "listingId",
    as: "product",
    onUpdate: "CASCADE",
    onDelete: "CASCADE",
  })
  declare product?: Products;
}
