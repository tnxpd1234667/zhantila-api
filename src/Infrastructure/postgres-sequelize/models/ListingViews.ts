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

export interface ListingViewsAttributes {
  viewId: string;
  userId: string | null;
  listingId: string;
  viewedAt: Date;
}

export interface ListingViewsCreationAttributes
  extends Optional<ListingViewsAttributes, "viewId" | "userId" | "viewedAt"> {}

@Table({
  tableName: "listing_views",
  timestamps: false,
  underscored: true,
})
export class ListingViews
  extends Model<ListingViewsAttributes, ListingViewsCreationAttributes>
  implements ListingViewsAttributes
{
  @PrimaryKey
  @Default(DataType.UUIDV4)
  @Column({ type: DataType.UUID, field: "view_id" })
  declare viewId: string;

  @ForeignKey(() => Users)
  @AllowNull(true)
  @Column({ type: DataType.UUID, field: "user_id" })
  declare userId: string | null;

  @ForeignKey(() => Listings)
  @AllowNull(false)
  @Column({ type: DataType.UUID, field: "listing_id" })
  declare listingId: string;

  @AllowNull(false)
  @Default(DataType.NOW)
  @Column({ type: DataType.DATE, field: "viewed_at" })
  declare viewedAt: Date;

  @BelongsTo(() => Users, {
    foreignKey: "userId",
    as: "user",
  })
  declare user?: Users | null;

  @BelongsTo(() => Listings, {
    foreignKey: "listingId",
    as: "listing",
  })
  declare listing?: Listings;
}
