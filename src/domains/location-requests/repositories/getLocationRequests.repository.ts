import { Op, type Transaction, type WhereOptions } from "sequelize";
import {
  LocationRequests,
  type LocationRequestsAttributes,
} from "../../../Infrastructure/postgres-sequelize/models/LocationRequests";
import type { LocationRequestRecord, LocationRequestsPage } from "../types/getLocationRequests.type";
import type { GetAllLocationRequestsParams } from "../types/getLocationRequests.type";

export class GetLocationRequestsRepository {
  async getAllLocationRequests(
    payload: GetAllLocationRequestsParams,
    transaction?: Transaction,
  ): Promise<LocationRequestsPage> {
    const {
      limit,
      page,
      order,
      search,
      requested_type,
      parent_location_id,
      requested_by_user_id,
      status,
      country_code,
    } = payload;

    const where: WhereOptions<LocationRequestsAttributes> = {
      ...(search !== undefined
        ? { requestedName: { [Op.iLike]: `%${search}%` } }
        : {}),
      ...(requested_type !== undefined ? { requestedType: requested_type } : {}),
      ...(parent_location_id !== undefined
        ? { parentLocationId: parent_location_id }
        : {}),
      ...(requested_by_user_id !== undefined
        ? { requestedByUserId: requested_by_user_id }
        : {}),
      ...(status !== undefined ? { status } : {}),
      ...(country_code !== undefined ? { countryCode: country_code } : {}),
    };

    const { count, rows } = await LocationRequests.findAndCountAll({
      where,
      order: [["createdAt", order]],
      limit,
      offset: (page - 1) * limit,
      transaction,
    });

    return {
      data: rows.map((row) => this.toRecord(row)),
      meta: { page, limit, total: count },
    };
  }

  async getOneLocationRequest(
    locationRequestId: string,
    transaction?: Transaction,
  ): Promise<LocationRequestRecord | null> {
    const locationRequest = await LocationRequests.findByPk(locationRequestId, {
      transaction,
    });

    if (!locationRequest) {
      return null;
    }

    return this.toRecord(locationRequest);
  }

  private toRecord(
    locationRequest: LocationRequests,
  ): LocationRequestRecord {
    return {
      id: locationRequest.id,
      requested_name: locationRequest.requestedName,
      requested_type: locationRequest.requestedType as LocationRequestRecord["requested_type"],
      parent_location_id: locationRequest.parentLocationId,
      country_code: locationRequest.countryCode,
      latitude: this.toNumber(locationRequest.latitude),
      longitude: this.toNumber(locationRequest.longitude),
      status: locationRequest.status,
      requested_by_user_id: locationRequest.requestedByUserId,
      created_at: locationRequest.createdAt,
      updated_at: locationRequest.updatedAt,
    };
  }

  private toNumber(value: string | number | null): number | null {
    if (value === null || value === undefined) {
      return null;
    }

    return Number(value);
  }
}
