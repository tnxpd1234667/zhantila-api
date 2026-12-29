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
  provider?: string | null;
  providerPlaceId?: string | null;
  formattedAddress?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  countryCode?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  attribution?: string | null;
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

  @AllowNull(true)
  @Column({ type: DataType.STRING(32), field: "provider" })
  declare provider: string | null;

  @AllowNull(true)
  @Column({ type: DataType.STRING(255), field: "provider_place_id" })
  declare providerPlaceId: string | null;

  @AllowNull(true)
  @Column({ type: DataType.TEXT, field: "formatted_address" })
  declare formattedAddress: string | null;

  @AllowNull(true)
  @Column({ type: DataType.STRING(120), field: "city" })
  declare city: string | null;

  @AllowNull(true)
  @Column({ type: DataType.STRING(120), field: "state" })
  declare state: string | null;

  @AllowNull(true)
  @Column({ type: DataType.STRING(120), field: "country" })
  declare country: string | null;

  @AllowNull(true)
  @Column({ type: DataType.STRING(8), field: "country_code" })
  declare countryCode: string | null;

  @AllowNull(true)
  @Column({ type: DataType.DOUBLE, field: "latitude" })
  declare latitude: number | null;

  @AllowNull(true)
  @Column({ type: DataType.DOUBLE, field: "longitude" })
  declare longitude: number | null;

  @AllowNull(true)
  @Column({ type: DataType.TEXT, field: "attribution" })
  declare attribution: string | null;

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
