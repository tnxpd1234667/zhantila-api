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
import { Locations, type LocationType } from "./Locations";
import { Users } from "./Users";

export type LocationRequestStatus = "pending" | "confirmed" | "rejected";

export interface LocationRequestsAttributes {
  id: string;
  requestedName: string;
  requestedType: LocationType;
  parentLocationId: string | null;
  countryCode: string;
  latitude: string | null;
  longitude: string | null;
  status: LocationRequestStatus;
  requestedByUserId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface LocationRequestsCreationAttributes
  extends Optional<
    LocationRequestsAttributes,
    | "id"
    | "parentLocationId"
    | "latitude"
    | "longitude"
    | "requestedByUserId"
    | "createdAt"
    | "updatedAt"
  > {}

@Table({
  tableName: "location_requests",
  timestamps: true,
  underscored: true,
})
export class LocationRequests
  extends Model<LocationRequestsAttributes, LocationRequestsCreationAttributes>
  implements LocationRequestsAttributes
{
  @PrimaryKey
  @Default(DataType.UUIDV4)
  @Column({ type: DataType.UUID, field: "id" })
  declare id: string;

  @AllowNull(false)
  @Column({ type: DataType.STRING(255), field: "requested_name" })
  declare requestedName: string;

  @AllowNull(false)
  @Column({ type: DataType.STRING(30), field: "requested_type" })
  declare requestedType: LocationType;

  @ForeignKey(() => Locations)
  @AllowNull(true)
  @Column({ type: DataType.UUID, field: "parent_location_id" })
  declare parentLocationId: string | null;

  @AllowNull(false)
  @Column({ type: DataType.CHAR(2), field: "country_code" })
  declare countryCode: string;

  @AllowNull(true)
  @Column({ type: DataType.DECIMAL(9, 6), field: "latitude" })
  declare latitude: string | null;

  @AllowNull(true)
  @Column({ type: DataType.DECIMAL(9, 6), field: "longitude" })
  declare longitude: string | null;

  @AllowNull(false)
  @Column({ type: DataType.STRING(20), field: "status" })
  declare status: LocationRequestStatus;

  @ForeignKey(() => Users)
  @AllowNull(true)
  @Column({ type: DataType.UUID, field: "requested_by_user_id" })
  declare requestedByUserId: string | null;

  @CreatedAt
  declare createdAt: Date;

  @UpdatedAt
  declare updatedAt: Date;

  @BelongsTo(() => Locations, {
    foreignKey: "parentLocationId",
    as: "parentLocation",
  })
  declare parentLocation?: Locations | null;

  @BelongsTo(() => Users, {
    foreignKey: "requestedByUserId",
    as: "requestedByUser",
  })
  declare requestedByUser?: Users | null;
}
