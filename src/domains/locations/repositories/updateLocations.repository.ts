import type { Transaction } from "sequelize";
import {
  Locations,
  type LocationsAttributes,
} from "../../../Infrastructure/postgres-sequelize/models/Locations";
import type { UpdateLocationResponse } from "../response-schemas/updateLocations.schema";
import type { UpdateLocationRepositoryParams } from "../types/updateLocations.type";

export class UpdateLocationsRepository {
  async updateLocation(
    locationId: string,
    payload: UpdateLocationRepositoryParams,
    transaction: Transaction,
  ): Promise<UpdateLocationResponse | null> {
    const changes: Partial<LocationsAttributes> = {};

    if (payload.name !== undefined) {
      changes.name = payload.name;
    }

    if (payload.type !== undefined) {
      changes.type = payload.type;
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

    if (Object.keys(changes).length === 0) {
      return null;
    }

    const [affectedCount, updatedLocations] = await Locations.update(changes, {
      where: { id: locationId },
      transaction,
      returning: true,
    });

    if (affectedCount === 0 || !updatedLocations[0]) {
      return null;
    }

    return this.toUpdateLocationResponse(updatedLocations[0]);
  }

  private toUpdateLocationResponse(location: Locations): UpdateLocationResponse {
    return {
      id: location.id,
      name: location.name,
      type: location.type as UpdateLocationResponse["type"],
      parent_location_id: location.parentLocationId,
      country_code: location.countryCode,
      latitude: this.toNumber(location.latitude),
      longitude: this.toNumber(location.longitude),
      created_at: location.createdAt,
      updated_at: location.updatedAt,
    };
  }

  private toNumber(value: string | number | null): number | null {
    if (value === null || value === undefined) {
      return null;
    }

    return Number(value);
  }
}
