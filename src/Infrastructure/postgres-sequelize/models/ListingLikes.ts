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

export interface ListingLikesAttributes {
  id: string;
  userId: string;
  listingId: string;
  likedAt: Date;
}

export interface ListingLikesCreationAttributes
  extends Optional<ListingLikesAttributes, "id" | "likedAt"> {}

@Table({
  tableName: "listing_likes",
  timestamps: false,
  underscored: true,
  indexes: [
    {
      name: "listing_likes_user_id_listing_id_key",
      unique: true,
      fields: ["user_id", "listing_id"],
    },
  ],
})
export class ListingLikes
  extends Model<ListingLikesAttributes, ListingLikesCreationAttributes>
  implements ListingLikesAttributes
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
  @Column({ type: DataType.DATE, field: "liked_at" })
  declare likedAt: Date;

  @BelongsTo(() => Users, {
    foreignKey: "userId",
    as: "user",
  })
  declare user?: Users;

  @BelongsTo(() => Listings, {
    foreignKey: "listingId",
    as: "listing",
    onUpdate: "CASCADE",
    onDelete: "CASCADE",
  })
  declare listing?: Listings;
}
