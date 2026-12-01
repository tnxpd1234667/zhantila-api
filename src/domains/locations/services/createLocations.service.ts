import { randomUUID } from "node:crypto";
import type { Transaction } from "sequelize";
import type { Sequelize } from "sequelize-typescript";
import type { GetPermissionService } from "../../../cross-cutting/authorization/service/getPermission.service";
import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";
import {
  ForbiddenError,
  UnauthorizedError,
} from "../../users/errors/user.errors";
import {
  InvalidLocationHierarchyError,
  LocationCountryCodeMismatchError,
  LocationCreationError,
  LocationNotFoundError,
} from "../errors/location.errors";
import type { CreateLocationsRepository } from "../repositories/createLocations.repository";
import type { CreateLocation } from "../request-schemas/createLocations.schema";
import type { CreateLocationResponse } from "../response-schemas/createLocations.schema";
import type { GetLocationsService } from "./getLocations.service";

const ALLOWED_PARENT_TYPES: Record<string, string[]> = {
  country: [],
  city: ["country"],
  district: ["country", "city"],
  neighborhood: ["district"],
};

export class CreateLocationsService {
  constructor(
    private readonly getPermissionService: GetPermissionService,
    private readonly getLocationsService: GetLocationsService,
    private readonly createLocationsRepository: CreateLocationsRepository,
    private readonly sequelize: Sequelize,
  ) {}

  async createLocation(
    userId: string,
    payload: CreateLocation,
    transaction?: Transaction,
  ): Promise<CreateLocationResponse> {
    if (!userId) {
      throw new UnauthorizedError();
    }

    const authorized = await this.getPermissionService.getPermission(
      userId,
      "location.create",
    );

    if (!authorized) {
      throw new ForbiddenError();
    }

    this.validateRootHierarchy(payload);

    const ownsTransaction = !transaction;
    const activeTransaction =
      transaction ?? (await this.sequelize.transaction());
    let transactionCommitted = false;

    try {
      if (payload.parent_location_id) {
        const parent = await this.getLocationsService.getOneLocation(
          payload.parent_location_id,
          activeTransaction,
        );

        if (!parent) {
          throw new LocationNotFoundError(
            "The requested parent location was not found.",
          );
        }

        this.validateParentHierarchy(payload, parent.type);

        if (
          parent.country_code.toUpperCase() !==
          payload.country_code.toUpperCase()
        ) {
          throw new LocationCountryCodeMismatchError();
        }
      }

      const now = new Date();
      const createdLocation =
        await this.createLocationsRepository.createLocation(
          {
            id: randomUUID(),
            name: payload.name,
            type: payload.type,
            parentLocationId: payload.parent_location_id,
            countryCode: payload.country_code,
            latitude: payload.latitude,
            longitude: payload.longitude,
            createdAt: now,
            updatedAt: now,
          },
          activeTransaction,
        );

      if (ownsTransaction) {
        await activeTransaction.commit();
        transactionCommitted = true;
      }

      return createdLocation;
    } catch (error) {
      if (ownsTransaction && !transactionCommitted) {
        await activeTransaction.rollback();
      }

      if (error instanceof ApplicationError) {
        throw error;
      }

      throw new LocationCreationError(error);
    }
  }

  private validateRootHierarchy(payload: CreateLocation): void {
    if (payload.type === "country" && payload.parent_location_id) {
      throw new InvalidLocationHierarchyError(
        "A country location cannot have a parent location.",
      );
    }

    if (payload.type !== "country" && !payload.parent_location_id) {
      throw new InvalidLocationHierarchyError(
        `A ${payload.type} location requires a parent location.`,
      );
    }
  }

  private validateParentHierarchy(
    payload: CreateLocation,
    parentType: string,
  ): void {
    const allowedParents = ALLOWED_PARENT_TYPES[payload.type] ?? [];

    if (!allowedParents.includes(parentType)) {
      throw new InvalidLocationHierarchyError(
        `A ${payload.type} location cannot be a child of a ${parentType} location.`,
      );
    }
  }
}
