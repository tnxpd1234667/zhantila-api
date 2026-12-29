import {
  BelongsTo,
  Column,
  DataType,
  ForeignKey,
  Model,
  PrimaryKey,
  Table,
} from "sequelize-typescript";
import { Listings } from "./Listings";
import { Orders } from "./Orders";
import { ReferralLinks } from "./ReferralLinks";
import { Users } from "./Users";

@Table({
  tableName: "referral_attributions",
  timestamps: false,
  underscored: true,
})
export class ReferralAttributions extends Model {
  @PrimaryKey
  @Column({ type: DataType.UUID, defaultValue: DataType.UUIDV4 })
  declare id: string;

  @ForeignKey(() => ReferralLinks)
  @Column({ field: "referral_link_id", type: DataType.UUID, allowNull: false })
  declare referralLinkId: string;

  @ForeignKey(() => Listings)
  @Column({ field: "listing_id", type: DataType.UUID, allowNull: false })
  declare listingId: string;

  @ForeignKey(() => Users)
  @Column({ field: "buyer_user_id", type: DataType.UUID, allowNull: false })
  declare buyerUserId: string;

  @ForeignKey(() => Users)
  @Column({ field: "reseller_user_id", type: DataType.UUID, allowNull: false })
  declare resellerUserId: string;

  @Column({ field: "attributed_at", type: DataType.DATE, allowNull: false })
  declare attributedAt: Date;

  @Column({ field: "expires_at", type: DataType.DATE, allowNull: false })
  declare expiresAt: Date;

  @ForeignKey(() => Orders)
  @Column({ field: "consumed_by_order_id", type: DataType.UUID, allowNull: true })
  declare consumedByOrderId: string | null;

  @BelongsTo(() => ReferralLinks, "referralLinkId")
  declare referralLink?: ReferralLinks;
}
