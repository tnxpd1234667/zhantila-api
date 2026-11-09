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
import { PlatformPermissions } from "./PlatformPermissions";
import { PlatformRoles } from "./PlatformRoles";

export interface PlatformRolePermissionsAttributes {
  id: string;
  roleId: string;
  permissionId: string;
}

export interface PlatformRolePermissionsCreationAttributes
  extends Optional<PlatformRolePermissionsAttributes, "id"> {}

@Table({
  tableName: "platform_role_permissions",
  timestamps: false,
  underscored: true,
  indexes: [
    {
      name: "platform_role_permissions_role_id_permission_id_key",
      unique: true,
      fields: ["role_id", "permission_id"],
    },
  ],
})
export class PlatformRolePermissions
  extends Model<
    PlatformRolePermissionsAttributes,
    PlatformRolePermissionsCreationAttributes
  >
  implements PlatformRolePermissionsAttributes
{
  @PrimaryKey
  @Default(DataType.UUIDV4)
  @Column({ type: DataType.UUID, field: "id" })
  declare id: string;

  @ForeignKey(() => PlatformRoles)
  @AllowNull(false)
  @Column({ type: DataType.UUID, field: "role_id" })
  declare roleId: string;

  @ForeignKey(() => PlatformPermissions)
  @AllowNull(false)
  @Column({ type: DataType.UUID, field: "permission_id" })
  declare permissionId: string;

  @BelongsTo(() => PlatformRoles, {
    foreignKey: "roleId",
    as: "role",
  })
  declare role?: PlatformRoles;

  @BelongsTo(() => PlatformPermissions, {
    foreignKey: "permissionId",
    as: "permission",
  })
  declare permission?: PlatformPermissions;
}
