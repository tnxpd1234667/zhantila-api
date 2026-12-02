import type { Optional } from "sequelize";
import {
  AllowNull,
  BelongsTo,
  Column,
  CreatedAt,
  DataType,
  Default,
  ForeignKey,
  HasMany,
  Model,
  PrimaryKey,
  Table,
  UpdatedAt,
} from "sequelize-typescript";
import { ListingLocations } from "./ListingLocations";
import { LocationRequests } from "./LocationRequests";
import { ShopLocations } from "./ShopLocations";
import { Users } from "./Users";

export type LocationType = "country" | "city" | "district" | "neighborhood";

export interface LocationsAttributes {
  id: string;
  name: string;
  type: LocationType;
  parentLocationId: string | null;
  countryCode: string;
  latitude: string | null;
  longitude: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface LocationsCreationAttributes
  extends Optional<
    LocationsAttributes,
    "id" | "parentLocationId" | "latitude" | "longitude" | "createdAt" | "updatedAt"
  > {}

@Table({
  tableName: "locations",
  timestamps: true,
  underscored: true,
})
export class Locations
  extends Model<LocationsAttributes, LocationsCreationAttributes>
  implements LocationsAttributes
{
  @PrimaryKey
  @Default(DataType.UUIDV4)
  @Column({ type: DataType.UUID, field: "id" })
  declare id: string;

  @AllowNull(false)
  @Column({ type: DataType.STRING(255), field: "name" })
  declare name: string;

  @AllowNull(false)
  @Column({ type: DataType.STRING(30), field: "type" })
  declare type: LocationType;

  @ForeignKey(() => Locations)
  @AllowNull(true)
  @Column({ type: DataType.UUID, field: "parent_location_id" })
  declare parentLocationId: string | null;

  @AllowNull(false)
  @Column({ type: DataType.CHAR(2), field: "country_code" })
  declare countryCode: string;

  @AllowNull(true)
  @Column({ type: DataType.DECIMAL(9, 6), field: "latitude" })
  declare latitude: string | null;

  @AllowNull(true)
  @Column({ type: DataType.DECIMAL(9, 6), field: "longitude" })
  declare longitude: string | null;

  @CreatedAt
  @Column({ field: "created_at" })
  declare createdAt: Date;

  @UpdatedAt
  @Column({ field: "updated_at" })
  declare updatedAt: Date;

  @BelongsTo(() => Locations, {
    foreignKey: "parentLocationId",
    as: "parentLocation",
  })
  declare parentLocation?: Locations | null;

  @HasMany(() => Locations, {
    foreignKey: "parentLocationId",
    as: "childLocations",
  })
  declare childLocations?: Locations[];

  @HasMany(() => Users, {
    foreignKey: "locationId",
    as: "users",
  })
  declare users?: Users[];

  @HasMany(() => LocationRequests, {
    foreignKey: "parentLocationId",
    as: "locationRequests",
  })
  declare locationRequests?: LocationRequests[];

  @HasMany(() => ShopLocations, {
    foreignKey: "locationId",
    as: "shopLocations",
  })
  declare shopLocations?: ShopLocations[];

  @HasMany(() => ListingLocations, {
    foreignKey: "locationId",
    as: "listingLocations",
  })
  declare listingLocations?: ListingLocations[];
}
