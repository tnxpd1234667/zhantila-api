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
import { PlatformRoles } from "./PlatformRoles";
import { Users } from "./Users";

export interface PlatformUserRolesAttributes {
  id: string;
  userId: string;
  roleId: string;
}

export interface PlatformUserRolesCreationAttributes
  extends Optional<PlatformUserRolesAttributes, "id"> {}

@Table({
  tableName: "platform_user_roles",
  timestamps: false,
  underscored: true,
  indexes: [
    {
      name: "platform_user_roles_user_id_role_id_key",
      unique: true,
      fields: ["user_id", "role_id"],
    },
  ],
})
export class PlatformUserRoles
  extends Model<
    PlatformUserRolesAttributes,
    PlatformUserRolesCreationAttributes
  >
  implements PlatformUserRolesAttributes
{
  @PrimaryKey
  @Default(DataType.UUIDV4)
  @Column({ type: DataType.UUID, field: "id" })
  declare id: string;

  @ForeignKey(() => Users)
  @AllowNull(false)
  @Column({ type: DataType.UUID, field: "user_id" })
  declare userId: string;

  @ForeignKey(() => PlatformRoles)
  @AllowNull(false)
  @Column({ type: DataType.UUID, field: "role_id" })
  declare roleId: string;

  @BelongsTo(() => Users, {
    foreignKey: "userId",
    as: "user",
  })
  declare user?: Users;

  @BelongsTo(() => PlatformRoles, {
    foreignKey: "roleId",
    as: "role",
  })
  declare role?: PlatformRoles;
}
