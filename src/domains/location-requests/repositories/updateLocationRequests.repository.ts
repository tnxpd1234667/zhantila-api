import type { Transaction } from "sequelize";
import {
  LocationRequests,
  type LocationRequestsAttributes,
} from "../../../Infrastructure/postgres-sequelize/models/LocationRequests";
import type { UpdateLocationRequestResponse } from "../response-schemas/updateLocationRequests.schema";
import type { UpdateLocationRequestRepositoryParams } from "../types/updateLocationRequests.type";

export class UpdateLocationRequestsRepository {
  async updateLocationRequest(
    locationRequestId: string,
    payload: UpdateLocationRequestRepositoryParams,
    transaction: Transaction,
  ): Promise<UpdateLocationRequestResponse | null> {
    const changes: Partial<LocationRequestsAttributes> = {};

    if (payload.requested_name !== undefined) {
      changes.requestedName = payload.requested_name;
    }

    if (payload.requested_type !== undefined) {
      changes.requestedType = payload.requested_type;
    }

    if (payload.parent_location_id !== undefined) {
      changes.parentLocationId = payload.parent_location_id;
    }

    if (payload.country_code !== undefined) {
      changes.countryCode = payload.country_code;
    }

    if (payload.latitude !== undefined) {
      changes.latitude =
        payload.latitude !== null ? String(payload.latitude) : null;
    }

    if (payload.longitude !== undefined) {
      changes.longitude =
        payload.longitude !== null ? String(payload.longitude) : null;
    }

    if (payload.status !== undefined) {
      changes.status = payload.status;
    }

    const [affectedCount, updatedRequests] = await LocationRequests.update(
      changes,
      {
        where: { id: locationRequestId },
        transaction,
        returning: true,
      },
    );

    if (affectedCount === 0 || !updatedRequests[0]) {
      return null;
    }

    const locationRequest = updatedRequests[0];

    return {
      id: locationRequest.id,
      requested_name: locationRequest.requestedName,
      requested_type: locationRequest.requestedType as UpdateLocationRequestResponse["requested_type"],
      parent_location_id: locationRequest.parentLocationId,
      country_code: locationRequest.countryCode,
      latitude: this.toNumber(locationRequest.latitude),
      longitude: this.toNumber(locationRequest.longitude),
      status: locationRequest.status,
      requested_by_user_id: locationRequest.requestedByUserId as string,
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
