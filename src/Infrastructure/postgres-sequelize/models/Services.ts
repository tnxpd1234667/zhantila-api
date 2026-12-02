import type { Optional } from "sequelize";
import {
  AllowNull,
  BelongsTo,
  Column,
  DataType,
  ForeignKey,
  Model,
  PrimaryKey,
  Table,
} from "sequelize-typescript";
import { Listings } from "./Listings";

export type PricingModel =
  | "fixed_price"
  | "per_hour"
  | "per_day"
  | "per_project";

export interface ServicesAttributes {
  listingId: string;
  pricingModel: PricingModel | null;
  priceRate: string | null;
}

export interface ServicesCreationAttributes
  extends Optional<ServicesAttributes, "pricingModel" | "priceRate"> {}

@Table({
  tableName: "services",
  timestamps: false,
  underscored: true,
})
export class Services
  extends Model<ServicesAttributes, ServicesCreationAttributes>
  implements ServicesAttributes
{
  @PrimaryKey
  @ForeignKey(() => Listings)
  @Column({ type: DataType.UUID, field: "listing_id" })
  declare listingId: string;

  @AllowNull(true)
  @Column({ type: DataType.STRING(60), field: "pricing_model" })
  declare pricingModel: PricingModel | null;

  @AllowNull(true)
  @Column({ type: DataType.DECIMAL(10, 2), field: "price_rate" })
  declare priceRate: string | null;

  @BelongsTo(() => Listings, {
    foreignKey: "listingId",
    as: "listing",
  })
  declare listing?: Listings;
}
