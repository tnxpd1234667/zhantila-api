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
import { ListingCommentLikes } from "./ListingCommentLikes";
import { Listings } from "./Listings";
import { Users } from "./Users";

export interface ListingCommentsAttributes {
  id: string;
  content: string;
  listingId: string;
  userId: string;
  parentCommentId: string | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ListingCommentsCreationAttributes
  extends Optional<
    ListingCommentsAttributes,
    "id" | "parentCommentId" | "deletedAt" | "createdAt" | "updatedAt"
  > {}

@Table({
  tableName: "listing_comments",
  timestamps: true,
  underscored: true,
})
export class ListingComments
  extends Model<ListingCommentsAttributes, ListingCommentsCreationAttributes>
  implements ListingCommentsAttributes
{
  @PrimaryKey
  @Default(DataType.UUIDV4)
  @Column({ type: DataType.UUID, field: "id" })
  declare id: string;

  @AllowNull(false)
  @Column({ type: DataType.TEXT, field: "content" })
  declare content: string;

  @ForeignKey(() => Listings)
  @AllowNull(false)
  @Column({ type: DataType.UUID, field: "listing_id" })
  declare listingId: string;

  @ForeignKey(() => Users)
  @AllowNull(false)
  @Column({ type: DataType.UUID, field: "user_id" })
  declare userId: string;

  @ForeignKey(() => ListingComments)
  @AllowNull(true)
  @Column({ type: DataType.UUID, field: "parent_comment_id" })
  declare parentCommentId: string | null;

  @AllowNull(true)
  @Column({ type: DataType.DATE, field: "deleted_at" })
  declare deletedAt: Date | null;

  @CreatedAt
  @Column({ field: "created_at" })
  declare createdAt: Date;

  @UpdatedAt
  @Column({ field: "updated_at" })
  declare updatedAt: Date;

  @BelongsTo(() => Listings, {
    foreignKey: "listingId",
    as: "listing",
    onUpdate: "CASCADE",
    onDelete: "CASCADE",
  })
  declare listing?: Listings;

  @BelongsTo(() => Users, {
    foreignKey: "userId",
    as: "user",
  })
  declare user?: Users;

  @BelongsTo(() => ListingComments, {
    foreignKey: "parentCommentId",
    as: "parentComment",
  })
  declare parentComment?: ListingComments | null;

  @HasMany(() => ListingComments, {
    foreignKey: "parentCommentId",
    as: "replies",
  })
  declare replies?: ListingComments[];

  @HasMany(() => ListingCommentLikes, {
    foreignKey: "listingCommentId",
    as: "commentLikes",
  })
  declare commentLikes?: ListingCommentLikes[];
}
