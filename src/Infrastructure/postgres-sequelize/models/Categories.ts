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
import { Listings } from "./Listings";
import { Shops } from "./Shops";
import { Users } from "./Users";

export interface CategoriesAttributes {
  id: string;
  name: string;
  isPublic: boolean;
  shopId: string | null;
  createdBy: string | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CategoriesCreationAttributes
  extends Optional<
    CategoriesAttributes,
    | "id"
    | "isPublic"
    | "shopId"
    | "createdBy"
    | "deletedAt"
    | "createdAt"
    | "updatedAt"
  > {}

@Table({
  tableName: "categories",
  timestamps: true,
  underscored: true,
})
export class Categories
  extends Model<CategoriesAttributes, CategoriesCreationAttributes>
  implements CategoriesAttributes
{
  @PrimaryKey
  @Default(DataType.UUIDV4)
  @Column({ type: DataType.UUID, field: "id" })
  declare id: string;

  @AllowNull(false)
  @Column({ type: DataType.STRING(255), field: "name" })
  declare name: string;

  @AllowNull(false)
  @Default(false)
  @Column({ type: DataType.BOOLEAN, field: "is_public" })
  declare isPublic: boolean;

  @ForeignKey(() => Shops)
  @AllowNull(true)
  @Column({ type: DataType.UUID, field: "shop_id" })
  declare shopId: string | null;

  @ForeignKey(() => Users)
  @AllowNull(true)
  @Column({ type: DataType.UUID, field: "created_by" })
  declare createdBy: string | null;

  @AllowNull(true)
  @Column({ type: DataType.DATE, field: "deleted_at" })
  declare deletedAt: Date | null;

  @CreatedAt
  declare createdAt: Date;

  @UpdatedAt
  declare updatedAt: Date;

  @BelongsTo(() => Shops, {
    foreignKey: "shopId",
    as: "shop",
  })
  declare shop?: Shops | null;

  @BelongsTo(() => Users, {
    foreignKey: "createdBy",
    as: "createdByUser",
  })
  declare createdByUser?: Users | null;

  @HasMany(() => Listings, {
    foreignKey: "categoryId",
    as: "listings",
  })
  declare listings?: Listings[];
}
