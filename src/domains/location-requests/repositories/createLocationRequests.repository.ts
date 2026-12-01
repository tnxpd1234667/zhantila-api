import type { Transaction } from "sequelize";
import { LocationRequests } from "../../../Infrastructure/postgres-sequelize/models/LocationRequests";
import type { CreateLocationRequestsResponse } from "../response-schemas/createLocationRequests.schema";
import type { CreateLocationRequestRepositoryParams } from "../types/createLocationRequests.type";

export class CreateLocationRequestsRepository {
  async createLocationRequest(
    payload: CreateLocationRequestRepositoryParams,
    transaction: Transaction,
  ): Promise<CreateLocationRequestsResponse> {
    const locationRequest = await LocationRequests.create(
      {
        requestedName: payload.requested_name,
        requestedType: payload.requested_type,
        parentLocationId: payload.parent_location_id ?? null,
        countryCode: payload.country_code,
        latitude:
          payload.latitude !== undefined ? String(payload.latitude) : null,
        longitude:
          payload.longitude !== undefined ? String(payload.longitude) : null,
        status: payload.status,
        requestedByUserId: payload.requested_by_user_id,
      },
      { transaction },
    );

    return {
      id: locationRequest.id,
      requested_name: locationRequest.requestedName,
      requested_type: locationRequest.requestedType as CreateLocationRequestsResponse["requested_type"],
      parent_location: locationRequest.parentLocationId,
      country_code: locationRequest.countryCode,
      latitude: this.toNumber(locationRequest.latitude),
      longitude: this.toNumber(locationRequest.longitude),
      status: locationRequest.status,
      requested_by_user: locationRequest.requestedByUserId,
    };
  }

  private toNumber(value: string | number | null): number | null {
    if (value === null || value === undefined) {
      return null;
    }

    return Number(value);
  }
}
