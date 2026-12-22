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

export interface ListingImagesAttributes {
  id: string;
  listingId: string;
  objectKey: string;
  displayOrder: number;
  createdAt: Date;
}

export interface ListingImagesCreationAttributes
  extends Optional<
    ListingImagesAttributes,
    "id" | "displayOrder" | "createdAt"
  > {}

@Table({
  tableName: "listing_images",
  timestamps: false,
  underscored: true,
})
export class ListingImages
  extends Model<ListingImagesAttributes, ListingImagesCreationAttributes>
  implements ListingImagesAttributes
{
  @PrimaryKey
  @Default(DataType.UUIDV4)
  @Column({ type: DataType.UUID, field: "id" })
  declare id: string;

  @ForeignKey(() => Listings)
  @AllowNull(false)
  @Column({ type: DataType.UUID, field: "listing_id" })
  declare listingId: string;

  @AllowNull(false)
  @Column({ type: DataType.STRING(255), field: "object_key" })
  declare objectKey: string;

  @AllowNull(false)
  @Default(0)
  @Column({ type: DataType.INTEGER, field: "display_order" })
  declare displayOrder: number;

  @AllowNull(false)
  @Default(DataType.NOW)
  @Column({ type: DataType.DATE, field: "created_at" })
  declare createdAt: Date;

  @BelongsTo(() => Listings, {
    foreignKey: "listingId",
    as: "listing",
  })
  declare listing?: Listings;
}
