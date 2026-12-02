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
import { Users } from "./Users";

export interface ListingSharesAttributes {
  id: string;
  userId: string;
  listingId: string;
  sharedAt: Date;
}

export interface ListingSharesCreationAttributes
  extends Optional<ListingSharesAttributes, "id" | "sharedAt"> {}

@Table({
  tableName: "listing_shares",
  timestamps: false,
  underscored: true,
})
export class ListingShares
  extends Model<ListingSharesAttributes, ListingSharesCreationAttributes>
  implements ListingSharesAttributes
{
  @PrimaryKey
  @Default(DataType.UUIDV4)
  @Column({ type: DataType.UUID, field: "id" })
  declare id: string;

  @ForeignKey(() => Users)
  @AllowNull(false)
  @Column({ type: DataType.UUID, field: "user_id" })
  declare userId: string;

  @ForeignKey(() => Listings)
  @AllowNull(false)
  @Column({ type: DataType.UUID, field: "listing_id" })
  declare listingId: string;

  @AllowNull(false)
  @Default(DataType.NOW)
  @Column({ type: DataType.DATE, field: "shared_at" })
  declare sharedAt: Date;

  @BelongsTo(() => Users, {
    foreignKey: "userId",
    as: "user",
  })
  declare user?: Users;

  @BelongsTo(() => Listings, {
    foreignKey: "listingId",
    as: "listing",
  })
  declare listing?: Listings;
}
