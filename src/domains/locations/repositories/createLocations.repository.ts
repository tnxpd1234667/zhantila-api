import type { Transaction } from "sequelize";
import { Locations } from "../../../Infrastructure/postgres-sequelize/models/Locations";
import type { CreateLocationResponse } from "../response-schemas/createLocations.schema";
import type { CreateLocationRepositoryParams } from "../types/createLocations.type";

export class CreateLocationsRepository {
  async createLocation(
    params: CreateLocationRepositoryParams,
    transaction: Transaction,
  ): Promise<CreateLocationResponse> {
    const location = await Locations.create(
      {
        id: params.id,
        name: params.name,
        type: params.type,
        parentLocationId: params.parentLocationId ?? null,
        countryCode: params.countryCode,
        latitude:
          params.latitude !== undefined ? String(params.latitude) : null,
        longitude:
          params.longitude !== undefined ? String(params.longitude) : null,
        createdAt: params.createdAt,
        updatedAt: params.updatedAt,
      },
      { transaction },
    );

    return {
      id: location.id,
      name: location.name,
      type: location.type as CreateLocationResponse["type"],
      parent_location_id: location.parentLocationId,
      country_code: location.countryCode,
      latitude: location.latitude,
      longitude: location.longitude,
      created_at: location.createdAt.toISOString(),
      updated_at: location.updatedAt.toISOString(),
    };
  }
}
