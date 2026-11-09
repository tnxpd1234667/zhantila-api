import type { Optional } from "sequelize";
import {
  AllowNull,
  Column,
  CreatedAt,
  DataType,
  Default,
  HasMany,
  Model,
  PrimaryKey,
  Table,
  Unique,
} from "sequelize-typescript";
import { PlatformRolePermissions } from "./PlatformRolePermissions";

export interface PlatformPermissionsAttributes {
  id: string;
  name: string;
  createdAt: Date;
}

export interface PlatformPermissionsCreationAttributes
  extends Optional<PlatformPermissionsAttributes, "id" | "createdAt"> {}

@Table({
  tableName: "platform_permissions",
  timestamps: true,
  updatedAt: false,
  underscored: true,
})
export class PlatformPermissions
  extends Model<
    PlatformPermissionsAttributes,
    PlatformPermissionsCreationAttributes
  >
  implements PlatformPermissionsAttributes
{
  @PrimaryKey
  @Default(DataType.UUIDV4)
  @Column({ type: DataType.UUID, field: "id" })
  declare id: string;

  @AllowNull(false)
  @Unique
  @Column({ type: DataType.STRING(255), field: "name" })
  declare name: string;

  @CreatedAt
  declare createdAt: Date;

  @HasMany(() => PlatformRolePermissions, {
    foreignKey: "permissionId",
    as: "rolePermissions",
  })
  declare rolePermissions?: PlatformRolePermissions[];
}
