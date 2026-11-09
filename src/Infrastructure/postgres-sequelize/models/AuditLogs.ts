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
import { Users } from "./Users";

export interface AuditLogsAttributes {
  id: string;
  timestamp: Date;
  actorUserId: string | null;
  action: string;
  targetType: string;
  targetId: string | null;
  requestId: string | null;
  changes: unknown | null;
  metadata: unknown | null;
}

export interface AuditLogsCreationAttributes
  extends Optional<
    AuditLogsAttributes,
    | "id"
    | "timestamp"
    | "actorUserId"
    | "targetId"
    | "requestId"
    | "changes"
    | "metadata"
  > {}

@Table({
  tableName: "audit_logs",
  timestamps: false,
  underscored: true,
})
export class AuditLogs
  extends Model<AuditLogsAttributes, AuditLogsCreationAttributes>
  implements AuditLogsAttributes
{
  @PrimaryKey
  @Default(DataType.UUIDV4)
  @Column({ type: DataType.UUID, field: "id" })
  declare id: string;

  @AllowNull(false)
  @Default(DataType.NOW)
  @Column({ type: DataType.DATE, field: "timestamp" })
  declare timestamp: Date;

  @ForeignKey(() => Users)
  @AllowNull(true)
  @Column({ type: DataType.UUID, field: "actor_user_id" })
  declare actorUserId: string | null;

  @AllowNull(false)
  @Column({ type: DataType.STRING(100), field: "action" })
  declare action: string;

  @AllowNull(false)
  @Column({ type: DataType.STRING(100), field: "target_type" })
  declare targetType: string;

  @AllowNull(true)
  @Column({ type: DataType.UUID, field: "target_id" })
  declare targetId: string | null;

  @AllowNull(true)
  @Column({ type: DataType.UUID, field: "request_id" })
  declare requestId: string | null;

  @AllowNull(true)
  @Column({ type: DataType.JSONB, field: "changes" })
  declare changes: unknown | null;

  @AllowNull(true)
  @Column({ type: DataType.JSONB, field: "metadata" })
  declare metadata: unknown | null;

  @BelongsTo(() => Users, {
    foreignKey: "actorUserId",
    as: "actor",
  })
  declare actor?: Users | null;
}
