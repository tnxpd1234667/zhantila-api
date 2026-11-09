import type { Optional } from "sequelize";
import {
  AllowNull,
  BelongsTo,
  Column,
  CreatedAt,
  DataType,
  Default,
  ForeignKey,
  Model,
  PrimaryKey,
  Table,
  UpdatedAt,
} from "sequelize-typescript";
import { Users } from "./Users";

export interface UserSettingsAttributes {
  id: string;
  userId: string | null;
  key: string;
  value: unknown;
  createdAt: Date;
  updatedAt: Date;
}

export interface UserSettingsCreationAttributes
  extends Optional<
    UserSettingsAttributes,
    "id" | "userId" | "createdAt" | "updatedAt"
  > {}

@Table({
  tableName: "user_settings",
  timestamps: true,
  underscored: true,
  indexes: [
    {
      name: "user_settings_key_user_id_key",
      unique: true,
      fields: ["key", "user_id"],
    },
  ],
})
export class UserSettings
  extends Model<UserSettingsAttributes, UserSettingsCreationAttributes>
  implements UserSettingsAttributes
{
  @PrimaryKey
  @Default(DataType.UUIDV4)
  @Column({ type: DataType.UUID, field: "id" })
  declare id: string;

  @ForeignKey(() => Users)
  @AllowNull(true)
  @Column({ type: DataType.UUID, field: "user_id" })
  declare userId: string | null;

  @AllowNull(false)
  @Column({ type: DataType.STRING(100), field: "key" })
  declare key: string;

  @AllowNull(false)
  @Column({ type: DataType.JSONB, field: "value" })
  declare value: unknown;

  @CreatedAt
  declare createdAt: Date;

  @UpdatedAt
  declare updatedAt: Date;

  @BelongsTo(() => Users, {
    foreignKey: "userId",
    as: "user",
  })
  declare user?: Users | null;
}
