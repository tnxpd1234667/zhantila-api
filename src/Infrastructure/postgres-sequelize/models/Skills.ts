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
import type { PricingModel } from "./Services";

export interface SkillsAttributes {
  listingId: string;
  pricingModel: PricingModel | null;
  priceRate: string | null;
}

export interface SkillsCreationAttributes
  extends Optional<SkillsAttributes, "pricingModel" | "priceRate"> {}

@Table({
  tableName: "skills",
  timestamps: false,
  underscored: true,
})
export class Skills
  extends Model<SkillsAttributes, SkillsCreationAttributes>
  implements SkillsAttributes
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
