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
  UpdatedAt,
} from "sequelize-typescript";
import { PlatformRolePermissions } from "./PlatformRolePermissions";
import { PlatformUserRoles } from "./PlatformUserRoles";

export interface PlatformRolesAttributes {
  id: string;
  name: string;
  weight: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface PlatformRolesCreationAttributes
  extends Optional<
    PlatformRolesAttributes,
    "id" | "createdAt" | "updatedAt"
  > {}

@Table({
  tableName: "platform_roles",
  timestamps: true,
  underscored: true,
})
export class PlatformRoles
  extends Model<PlatformRolesAttributes, PlatformRolesCreationAttributes>
  implements PlatformRolesAttributes
{
  @PrimaryKey
  @Default(DataType.UUIDV4)
  @Column({ type: DataType.UUID, field: "id" })
  declare id: string;

  @AllowNull(false)
  @Unique
  @Column({ type: DataType.STRING(100), field: "name" })
  declare name: string;

  @AllowNull(false)
  @Column({ type: DataType.INTEGER, field: "weight" })
  declare weight: number;

  @CreatedAt
  declare createdAt: Date;

  @UpdatedAt
  declare updatedAt: Date;

  @HasMany(() => PlatformUserRoles, {
    foreignKey: "roleId",
    as: "userRoles",
  })
  declare userRoles?: PlatformUserRoles[];

  @HasMany(() => PlatformRolePermissions, {
    foreignKey: "roleId",
    as: "rolePermissions",
  })
  declare rolePermissions?: PlatformRolePermissions[];
}
