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
import { Listings } from "./Listings";
import { Locations } from "./Locations";

export interface ListingLocationsAttributes {
  id: string;
  listingId: string;
  locationId: string;
}

export interface ListingLocationsCreationAttributes
  extends Optional<ListingLocationsAttributes, "id"> {}

@Table({
  tableName: "listing_locations",
  timestamps: false,
  underscored: true,
  indexes: [
    {
      name: "listing_locations_listing_id_location_id_key",
      unique: true,
      fields: ["listing_id", "location_id"],
    },
  ],
})
export class ListingLocations
  extends Model<
    ListingLocationsAttributes,
    ListingLocationsCreationAttributes
  >
  implements ListingLocationsAttributes
{
  @PrimaryKey
  @Default(DataType.UUIDV4)
  @Column({ type: DataType.UUID, field: "id" })
  declare id: string;

  @ForeignKey(() => Listings)
  @AllowNull(false)
  @Column({ type: DataType.UUID, field: "listing_id" })
  declare listingId: string;

  @ForeignKey(() => Locations)
  @AllowNull(false)
  @Column({ type: DataType.UUID, field: "location_id" })
  declare locationId: string;

  @BelongsTo(() => Listings, {
    foreignKey: "listingId",
    as: "listing",
    onUpdate: "CASCADE",
    onDelete: "CASCADE",
  })
  declare listing?: Listings;

  @BelongsTo(() => Locations, {
    foreignKey: "locationId",
    as: "location",
    onUpdate: "CASCADE",
    onDelete: "RESTRICT",
  })
  declare location?: Locations;
}
