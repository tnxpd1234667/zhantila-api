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
import { Categories } from "./Categories";
import { Listings } from "./Listings";
import { ShopFollows } from "./ShopFollows";
import { ShopLocations } from "./ShopLocations";
import { Users } from "./Users";

export type ShopStatus = "unverified" | "verified" | "partner";

export interface ShopsAttributes {
  id: string;
  displayName: string;
  description: string | null;
  status: ShopStatus;
  isClosed: boolean;
  ownerId: string;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ShopsCreationAttributes
  extends Optional<
    ShopsAttributes,
    "id" | "description" | "isClosed" | "deletedAt" | "createdAt" | "updatedAt"
  > {}

@Table({
  tableName: "shops",
  timestamps: true,
  underscored: true,
})
export class Shops
  extends Model<ShopsAttributes, ShopsCreationAttributes>
  implements ShopsAttributes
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

  @AllowNull(false)
  @Column({ type: DataType.STRING(100), field: "status" })
  declare status: ShopStatus;

  @AllowNull(false)
  @Default(false)
  @Column({ type: DataType.BOOLEAN, field: "is_closed" })
  declare isClosed: boolean;

  @ForeignKey(() => Users)
  @AllowNull(false)
  @Column({ type: DataType.UUID, field: "owner_id" })
  declare ownerId: string;

  @AllowNull(true)
  @Column({ type: DataType.DATE, field: "deleted_at" })
  declare deletedAt: Date | null;

  @CreatedAt
  declare createdAt: Date;

  @UpdatedAt
  declare updatedAt: Date;

  @BelongsTo(() => Users, {
    foreignKey: "ownerId",
    as: "owner",
  })
  declare owner?: Users;

  @HasMany(() => ShopFollows, {
    foreignKey: "shopId",
    as: "follows",
  })
  declare follows?: ShopFollows[];

  @HasMany(() => ShopLocations, {
    foreignKey: "shopId",
    as: "locations",
  })
  declare locations?: ShopLocations[];

  @HasMany(() => Categories, {
    foreignKey: "shopId",
    as: "categories",
  })
  declare categories?: Categories[];

  @HasMany(() => Listings, {
    foreignKey: "shopId",
    as: "listings",
  })
  declare listings?: Listings[];
}
