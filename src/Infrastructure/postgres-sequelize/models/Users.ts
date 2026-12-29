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
  Unique,
  UpdatedAt,
} from "sequelize-typescript";
import { AuditLogs } from "./AuditLogs";
import { Categories } from "./Categories";
import { ListingCommentLikes } from "./ListingCommentLikes";
import { ListingComments } from "./ListingComments";
import { ListingLikes } from "./ListingLikes";
import { ListingReviews } from "./ListingReviews";
import { ListingShares } from "./ListingShares";
import { ListingViews } from "./ListingViews";
import { ListingWishlists } from "./ListingWishlists";
import { LocationRequests } from "./LocationRequests";
import { Locations } from "./Locations";
import { PlatformSettings } from "./PlatformSettings";
import { PlatformUserRoles } from "./PlatformUserRoles";
import { ShopFollows } from "./ShopFollows";
import { Shops } from "./Shops";
import { UserSettings } from "./UserSettings";

/** Optional account preference snapshot, independent of the legacy location FK. */
export interface UserLocationPreference {
  provider: "geoapify";
  provider_place_id: string;
  display_name: string;
  formatted_address: string;
  city: string | null;
  state: string | null;
  country: string | null;
  country_code: string | null;
  latitude: number;
  longitude: number;
  result_type: string | null;
  attribution: string;
}

export interface UsersAttributes {
  id: string;
  keycloakSubject: string;
  email: string;
  displayName: string;
  refCode: string | null;
  locationId: string;
  locationPreference: UserLocationPreference | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface UsersCreationAttributes
  extends Optional<
    UsersAttributes,
    "id" | "refCode" | "locationPreference" | "deletedAt" | "createdAt" | "updatedAt"
  > {}

@Table({
  tableName: "users",
  timestamps: true,
  underscored: true,
})
export class Users
  extends Model<UsersAttributes, UsersCreationAttributes>
  implements UsersAttributes
{
  @PrimaryKey
  @Default(DataType.UUIDV4)
  @Column({ type: DataType.UUID, field: "id" })
  declare id: string;

  @AllowNull(false)
  @Unique
  @Column({ type: DataType.STRING(255), field: "keycloak_subject" })
  declare keycloakSubject: string;

  @AllowNull(false)
  @Unique
  @Column({ type: DataType.STRING(255), field: "email" })
  declare email: string;

  @AllowNull(false)
  @Column({ type: DataType.STRING(255), field: "display_name" })
  declare displayName: string;

  @AllowNull(true)
  @Unique
  @Column({ type: DataType.STRING(10), field: "ref_code" })
  declare refCode: string | null;

  @ForeignKey(() => Locations)
  @AllowNull(false)
  @Column({ type: DataType.UUID, field: "location_id" })
  declare locationId: string;

  @AllowNull(true)
  @Column({ type: DataType.JSONB, field: "location_preference" })
  declare locationPreference: UserLocationPreference | null;

  @AllowNull(true)
  @Column({ type: DataType.DATE, field: "deleted_at" })
  declare deletedAt: Date | null;

  @CreatedAt
  declare createdAt: Date;

  @UpdatedAt
  declare updatedAt: Date;

  @BelongsTo(() => Locations, {
    foreignKey: "locationId",
    as: "location",
  })
  declare location?: Locations;

  @HasMany(() => PlatformUserRoles, {
    foreignKey: "userId",
    as: "platformUserRoles",
  })
  declare platformUserRoles?: PlatformUserRoles[];

  @HasMany(() => Shops, {
    foreignKey: "ownerId",
    as: "ownedShops",
  })
  declare ownedShops?: Shops[];

  @HasMany(() => ShopFollows, {
    foreignKey: "userId",
    as: "shopFollows",
  })
  declare shopFollows?: ShopFollows[];

  @HasMany(() => LocationRequests, {
    foreignKey: "requestedByUserId",
    as: "locationRequests",
  })
  declare locationRequests?: LocationRequests[];

  @HasMany(() => PlatformSettings, {
    foreignKey: "updatedByUserId",
    as: "updatedPlatformSettings",
  })
  declare updatedPlatformSettings?: PlatformSettings[];

  @HasMany(() => UserSettings, {
    foreignKey: "userId",
    as: "userSettings",
  })
  declare userSettings?: UserSettings[];

  @HasMany(() => AuditLogs, {
    foreignKey: "actorUserId",
    as: "auditLogs",
  })
  declare auditLogs?: AuditLogs[];

  @HasMany(() => Categories, {
    foreignKey: "createdBy",
    as: "createdCategories",
  })
  declare createdCategories?: Categories[];

  @HasMany(() => ListingViews, {
    foreignKey: "userId",
    as: "listingViews",
  })
  declare listingViews?: ListingViews[];

  @HasMany(() => ListingComments, {
    foreignKey: "userId",
    as: "listingComments",
  })
  declare listingComments?: ListingComments[];

  @HasMany(() => ListingLikes, {
    foreignKey: "userId",
    as: "listingLikes",
  })
  declare listingLikes?: ListingLikes[];

  @HasMany(() => ListingWishlists, {
    foreignKey: "userId",
    as: "listingWishlists",
  })
  declare listingWishlists?: ListingWishlists[];

  @HasMany(() => ListingCommentLikes, {
    foreignKey: "userId",
    as: "listingCommentLikes",
  })
  declare listingCommentLikes?: ListingCommentLikes[];

  @HasMany(() => ListingReviews, {
    foreignKey: "userId",
    as: "listingReviews",
  })
  declare listingReviews?: ListingReviews[];

  @HasMany(() => ListingShares, {
    foreignKey: "userId",
    as: "listingShares",
  })
  declare listingShares?: ListingShares[];
}
