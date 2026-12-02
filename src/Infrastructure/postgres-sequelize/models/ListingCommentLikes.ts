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
import { ListingComments } from "./ListingComments";
import { Users } from "./Users";

export interface ListingCommentLikesAttributes {
  id: string;
  userId: string;
  listingCommentId: string;
  likedAt: Date;
}

export interface ListingCommentLikesCreationAttributes
  extends Optional<ListingCommentLikesAttributes, "id" | "likedAt"> {}

@Table({
  tableName: "listing_comment_likes",
  timestamps: false,
  underscored: true,
  indexes: [
    {
      name: "listing_comment_likes_user_id_listing_comment_id_key",
      unique: true,
      fields: ["user_id", "listing_comment_id"],
    },
  ],
})
export class ListingCommentLikes
  extends Model<
    ListingCommentLikesAttributes,
    ListingCommentLikesCreationAttributes
  >
  implements ListingCommentLikesAttributes
{
  @PrimaryKey
  @Default(DataType.UUIDV4)
  @Column({ type: DataType.UUID, field: "id" })
  declare id: string;

  @ForeignKey(() => Users)
  @AllowNull(false)
  @Column({ type: DataType.UUID, field: "user_id" })
  declare userId: string;

  @ForeignKey(() => ListingComments)
  @AllowNull(false)
  @Column({ type: DataType.UUID, field: "listing_comment_id" })
  declare listingCommentId: string;

  @AllowNull(false)
  @Default(DataType.NOW)
  @Column({ type: DataType.DATE, field: "liked_at" })
  declare likedAt: Date;

  @BelongsTo(() => Users, {
    foreignKey: "userId",
    as: "user",
  })
  declare user?: Users;

  @BelongsTo(() => ListingComments, {
    foreignKey: "listingCommentId",
    as: "listingComment",
  })
  declare listingComment?: ListingComments;
}
