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
import { Shops } from "./Shops";
import { Users } from "./Users";

export interface ShopFollowsAttributes {
  id: string;
  userId: string;
  shopId: string;
  followedAt: Date;
}

export interface ShopFollowsCreationAttributes
  extends Optional<ShopFollowsAttributes, "id" | "followedAt"> {}

@Table({
  tableName: "shop_follows",
  timestamps: false,
  underscored: true,
  indexes: [
    {
      name: "shop_follows_user_id_shop_id_key",
      unique: true,
      fields: ["user_id", "shop_id"],
    },
  ],
})
export class ShopFollows
  extends Model<ShopFollowsAttributes, ShopFollowsCreationAttributes>
  implements ShopFollowsAttributes
{
  @PrimaryKey
  @Default(DataType.UUIDV4)
  @Column({ type: DataType.UUID, field: "id" })
  declare id: string;

  @ForeignKey(() => Users)
  @AllowNull(false)
  @Column({ type: DataType.UUID, field: "user_id" })
  declare userId: string;

  @ForeignKey(() => Shops)
  @AllowNull(false)
  @Column({ type: DataType.UUID, field: "shop_id" })
  declare shopId: string;

  @AllowNull(false)
  @Default(DataType.NOW)
  @Column({ type: DataType.DATE, field: "followed_at" })
  declare followedAt: Date;

  @BelongsTo(() => Users, {
    foreignKey: "userId",
    as: "user",
  })
  declare user?: Users;

  @BelongsTo(() => Shops, {
    foreignKey: "shopId",
    as: "shop",
  })
  declare shop?: Shops;
}
