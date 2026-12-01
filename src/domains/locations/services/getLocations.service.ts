import type { Transaction } from "sequelize";
import type { Locations } from "../../../Infrastructure/postgres-sequelize/models/Locations";
import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";
import type { PaginationResponse } from "../../../shared/types/pagination";
import { LocationReadError } from "../errors/location.errors";
import type { GetLocationsRepository } from "../repositories/getLocations.repository";
import type {
  GetHierarchicalLocationSchema,
  GetLocationSchema,
} from "../response-schemas/getLocations.schema";
import type { GetAllLocationsParams } from "../types/getLocations.type";

export class GetLocationsService {
  constructor(
    private readonly getLocationsRepository: GetLocationsRepository,
  ) {}

  async getAllLocations(
    params: GetAllLocationsParams,
    transaction?: Transaction,
  ): Promise<PaginationResponse<GetHierarchicalLocationSchema>> {
    try {
      return await this.getLocationsRepository.getAllLocations(
        params,
        transaction,
      );
    } catch (error) {
      if (error instanceof ApplicationError) {
        throw error;
      }

      throw new LocationReadError(error);
    }
  }

  async getLocationsByIds(
    locationIds: string[],
    transaction?: Transaction,
  ): Promise<Locations[]> {
    try {
      return await this.getLocationsRepository.getLocationsByIds(
        locationIds,
        transaction,
      );
    } catch (error) {
      if (error instanceof ApplicationError) {
        throw error;
      }

      throw new LocationReadError(error);
    }
  }

  async getOneLocation(
    locationId: string,
    transaction?: Transaction,
  ): Promise<GetLocationSchema | null> {
    try {
      return await this.getLocationsRepository.getOneLocation(
        locationId,
        transaction,
      );
    } catch (error) {
      if (error instanceof ApplicationError) {
        throw error;
      }

      throw new LocationReadError(error);
    }
  }
}
