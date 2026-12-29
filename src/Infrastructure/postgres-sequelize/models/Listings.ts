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
  HasOne,
  Model,
  PrimaryKey,
  Table,
  UpdatedAt,
} from "sequelize-typescript";
import { Categories } from "./Categories";
import { ListingComments } from "./ListingComments";
import { ListingImages } from "./ListingImages";
import { ListingLikes } from "./ListingLikes";
import { ListingLocations } from "./ListingLocations";
import { ListingReviews } from "./ListingReviews";
import { ListingShares } from "./ListingShares";
import { ListingViews } from "./ListingViews";
import { ListingWishlists } from "./ListingWishlists";
import { Products } from "./Products";
import { Services } from "./Services";
import { Shops } from "./Shops";
import { Skills } from "./Skills";

export type ListingType = "product" | "service" | "skill";

export type ListingStatus =
  | "draft"
  | "pending_review"
  | "published"
  | "rejected"
  | "archived"
  | "suspended";

export interface ListingsAttributes {
  id: string;
  displayName: string;
  description: string | null;
  tags: string[] | null;
  additionalAttributes: unknown | null;
  listingType: ListingType;
  listingStatus: ListingStatus | null;
  isResellerProgramActive: boolean;
  resellerCommissionPercent: string | null;
  deletedAt: Date | null;
  shopId: string;
  categoryId: string | null;
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ListingsCreationAttributes
  extends Optional<
    ListingsAttributes,
    | "id"
    | "description"
    | "tags"
    | "additionalAttributes"
    | "listingStatus"
    | "isResellerProgramActive"
    | "resellerCommissionPercent"
    | "deletedAt"
    | "categoryId"
    | "publishedAt"
    | "createdAt"
    | "updatedAt"
  > {}

@Table({
  tableName: "listings",
  timestamps: true,
  underscored: true,
})
export class Listings
  extends Model<ListingsAttributes, ListingsCreationAttributes>
  implements ListingsAttributes
{
  @PrimaryKey
  @Default(DataType.UUIDV4)
  @Column({ type: DataType.UUID, field: "id" })
  declare id: string;

  @AllowNull(false)
  @Column({ type: DataType.STRING(255), field: "display_name" })
  declare displayName: string;

  @AllowNull(true)
  @Column({ type: DataType.TEXT, field: "description" })
  declare description: string | null;

  @AllowNull(true)
  @Column({ type: DataType.ARRAY(DataType.TEXT), field: "tags" })
  declare tags: string[] | null;

  @AllowNull(true)
  @Column({ type: DataType.JSONB, field: "additional_attributes" })
  declare additionalAttributes: unknown | null;

  @AllowNull(false)
  @Column({ type: DataType.STRING(20), field: "listing_type" })
  declare listingType: ListingType;

  @AllowNull(true)
  @Column({ type: DataType.STRING(60), field: "listing_status" })
  declare listingStatus: ListingStatus | null;

  @AllowNull(false)
  @Default(false)
  @Column({ type: DataType.BOOLEAN, field: "is_reseller_program_active" })
  declare isResellerProgramActive: boolean;

  @AllowNull(true)
  @Column({ type: DataType.DECIMAL(5, 2), field: "reseller_commission_percent" })
  declare resellerCommissionPercent: string | null;

  @AllowNull(true)
  @Column({ type: DataType.DATE, field: "deleted_at" })
  declare deletedAt: Date | null;

  @ForeignKey(() => Shops)
  @AllowNull(false)
  @Column({ type: DataType.UUID, field: "shop_id" })
  declare shopId: string;

  @ForeignKey(() => Categories)
  @AllowNull(true)
  @Column({ type: DataType.UUID, field: "category_id" })
  declare categoryId: string | null;

  @AllowNull(true)
  @Column({ type: DataType.DATE, field: "published_at" })
  declare publishedAt: Date | null;

  @CreatedAt
  declare createdAt: Date;

  @UpdatedAt
  declare updatedAt: Date;

  @BelongsTo(() => Shops, {
    foreignKey: "shopId",
    as: "shop",
  })
  declare shop?: Shops;

  @BelongsTo(() => Categories, {
    foreignKey: "categoryId",
    as: "category",
  })
  declare category?: Categories | null;

  @HasOne(() => Products, {
    foreignKey: "listingId",
    as: "product",
  })
  declare product?: Products;

  @HasOne(() => Services, {
    foreignKey: "listingId",
    as: "service",
  })
  declare service?: Services;

  @HasOne(() => Skills, {
    foreignKey: "listingId",
    as: "skill",
  })
  declare skill?: Skills;

  @HasMany(() => ListingImages, {
    foreignKey: "listingId",
    as: "images",
  })
  declare images?: ListingImages[];

  @HasMany(() => ListingLocations, {
    foreignKey: "listingId",
    as: "listingLocations",
  })
  declare listingLocations?: ListingLocations[];

  @HasMany(() => ListingViews, {
    foreignKey: "listingId",
    as: "views",
  })
  declare views?: ListingViews[];

  @HasMany(() => ListingComments, {
    foreignKey: "listingId",
    as: "comments",
  })
  declare comments?: ListingComments[];

  @HasMany(() => ListingLikes, {
    foreignKey: "listingId",
    as: "likes",
  })
  declare likes?: ListingLikes[];

  @HasMany(() => ListingWishlists, {
    foreignKey: "listingId",
    as: "wishlists",
  })
  declare wishlists?: ListingWishlists[];

  @HasMany(() => ListingReviews, {
    foreignKey: "listingId",
    as: "reviews",
  })
  declare reviews?: ListingReviews[];

  @HasMany(() => ListingShares, {
    foreignKey: "listingId",
    as: "shares",
  })
  declare shares?: ListingShares[];
}
