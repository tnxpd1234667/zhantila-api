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
  Unique,
  UpdatedAt,
} from "sequelize-typescript";
import { Users } from "./Users";

export interface PlatformSettingsAttributes {
  id: string;
  key: string;
  value: unknown;
  description: string | null;
  updatedByUserId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface PlatformSettingsCreationAttributes
  extends Optional<
    PlatformSettingsAttributes,
    "id" | "description" | "updatedByUserId" | "createdAt" | "updatedAt"
  > {}

@Table({
  tableName: "platform_settings",
  timestamps: true,
  underscored: true,
})
export class PlatformSettings
  extends Model<PlatformSettingsAttributes, PlatformSettingsCreationAttributes>
  implements PlatformSettingsAttributes
{
  @PrimaryKey
  @Default(DataType.UUIDV4)
  @Column({ type: DataType.UUID, field: "id" })
  declare id: string;

  @AllowNull(false)
  @Unique
  @Column({ type: DataType.STRING(100), field: "key" })
  declare key: string;

  @AllowNull(false)
  @Column({ type: DataType.JSONB, field: "value" })
  declare value: unknown;

  @AllowNull(true)
  @Column({ type: DataType.TEXT, field: "description" })
  declare description: string | null;

  @ForeignKey(() => Users)
  @AllowNull(true)
  @Column({ type: DataType.UUID, field: "updated_by_user_id" })
  declare updatedByUserId: string | null;

  @CreatedAt
  declare createdAt: Date;

  @UpdatedAt
  declare updatedAt: Date;

  @BelongsTo(() => Users, {
    foreignKey: "updatedByUserId",
    as: "updatedByUser",
  })
  declare updatedByUser?: Users | null;
}
