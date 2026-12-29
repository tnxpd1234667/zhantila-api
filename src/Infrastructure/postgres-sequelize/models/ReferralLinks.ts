import {
  BelongsTo,
  Column,
  CreatedAt,
  DataType,
  ForeignKey,
  Model,
  PrimaryKey,
  Table,
} from "sequelize-typescript";
import { Listings } from "./Listings";
import { Users } from "./Users";

@Table({
  tableName: "referral_links",
  timestamps: true,
  updatedAt: false,
  underscored: true,
})
export class ReferralLinks extends Model {
  @PrimaryKey
  @Column({ type: DataType.UUID, defaultValue: DataType.UUIDV4 })
  declare id: string;

  @Column({ type: DataType.STRING(64), allowNull: false, unique: true })
  declare code: string;

  @ForeignKey(() => Listings)
  @Column({ field: "listing_id", type: DataType.UUID, allowNull: false })
  declare listingId: string;

  @ForeignKey(() => Users)
  @Column({ field: "reseller_user_id", type: DataType.UUID, allowNull: false })
  declare resellerUserId: string;

  @CreatedAt
  @Column({ field: "created_at", type: DataType.DATE })
  declare createdAt: Date;

  @BelongsTo(() => Listings, "listingId")
  declare listing?: Listings;

  @BelongsTo(() => Users, "resellerUserId")
  declare resellerUser?: Users;
}
