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
import { Locations } from "./Locations";
import { Shops } from "./Shops";

export interface ShopLocationsAttributes {
  id: string;
  shopId: string;
  locationId: string;
}

export interface ShopLocationsCreationAttributes
  extends Optional<ShopLocationsAttributes, "id"> {}

@Table({
  tableName: "shop_locations",
  timestamps: false,
  underscored: true,
  indexes: [
    {
      name: "shop_locations_shop_id_location_id_key",
      unique: true,
      fields: ["shop_id", "location_id"],
    },
  ],
})
export class ShopLocations
  extends Model<ShopLocationsAttributes, ShopLocationsCreationAttributes>
  implements ShopLocationsAttributes
{
  @PrimaryKey
  @Default(DataType.UUIDV4)
  @Column({ type: DataType.UUID, field: "id" })
  declare id: string;

  @ForeignKey(() => Shops)
  @AllowNull(false)
  @Column({ type: DataType.UUID, field: "shop_id" })
  declare shopId: string;

  @ForeignKey(() => Locations)
  @AllowNull(false)
  @Column({ type: DataType.UUID, field: "location_id" })
  declare locationId: string;

  @BelongsTo(() => Shops, {
    foreignKey: "shopId",
    as: "shop",
  })
  declare shop?: Shops;

  @BelongsTo(() => Locations, {
    foreignKey: "locationId",
    as: "location",
  })
  declare location?: Locations;
}
