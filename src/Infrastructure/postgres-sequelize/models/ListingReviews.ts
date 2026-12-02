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

export interface ListingReviewsAttributes {
  id: string;
  rating: number;
  comment: string | null;
  userId: string;
  listingId: string;
  reviewedAt: Date;
}

export interface ListingReviewsCreationAttributes
  extends Optional<
    ListingReviewsAttributes,
    "id" | "comment" | "reviewedAt"
  > {}

@Table({
  tableName: "listing_reviews",
  timestamps: false,
  underscored: true,
  indexes: [
    {
      name: "listing_reviews_user_id_listing_id_key",
      unique: true,
      fields: ["user_id", "listing_id"],
    },
  ],
})
export class ListingReviews
  extends Model<ListingReviewsAttributes, ListingReviewsCreationAttributes>
  implements ListingReviewsAttributes
{
  @PrimaryKey
  @Default(DataType.UUIDV4)
  @Column({ type: DataType.UUID, field: "id" })
  declare id: string;

  @AllowNull(false)
  @Column({ type: DataType.INTEGER, field: "rating" })
  declare rating: number;

  @AllowNull(true)
  @Column({ type: DataType.TEXT, field: "comment" })
  declare comment: string | null;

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
  @Column({ type: DataType.DATE, field: "reviewed_at" })
  declare reviewedAt: Date;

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
