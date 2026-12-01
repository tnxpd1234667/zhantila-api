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
  LocationNotFoundError,
  LocationUpdateError,
} from "../errors/location.errors";
import type { UpdateLocationsRepository } from "../repositories/updateLocations.repository";
import type { UpdateLocation } from "../request-schemas/updateLocations.schema";
import type { GetLocationSchema } from "../response-schemas/getLocations.schema";
import type { UpdateLocationResponse } from "../response-schemas/updateLocations.schema";
import type { GetLocationsService } from "./getLocations.service";

const ALLOWED_PARENT_TYPES: Record<string, string[]> = {
  country: [],
  city: ["country"],
  district: ["country", "city"],
  neighborhood: ["district"],
};

export class UpdateLocationsService {
  constructor(
    private readonly getPermissionService: GetPermissionService,
    private readonly getLocationsService: GetLocationsService,
    private readonly updateLocationsRepository: UpdateLocationsRepository,
    private readonly sequelize: Sequelize,
  ) {}

  async updateLocation(
    userId: string,
    locationId: string,
    payload: UpdateLocation,
    transaction?: Transaction,
  ): Promise<UpdateLocationResponse> {
    if (!userId) {
      throw new UnauthorizedError();
    }

    const authorized = await this.getPermissionService.getPermission(
      userId,
      "location.update",
    );

    if (!authorized) {
      throw new ForbiddenError();
    }

    if (payload.parent_location_id === locationId) {
      throw new InvalidLocationHierarchyError(
        "A location cannot be its own parent.",
      );
    }

    const ownsTransaction = !transaction;
    const activeTransaction =
      transaction ?? (await this.sequelize.transaction());
    let transactionCommitted = false;

    try {
      await this.validateHierarchyChange(
        locationId,
        payload,
        activeTransaction,
      );

      const updatedLocation =
        await this.updateLocationsRepository.updateLocation(
          locationId,
          payload,
          activeTransaction,
        );

      if (!updatedLocation) {
        throw new LocationNotFoundError();
      }

      if (ownsTransaction) {
        await activeTransaction.commit();
        transactionCommitted = true;
      }

      return updatedLocation;
    } catch (error) {
      if (ownsTransaction && !transactionCommitted) {
        await activeTransaction.rollback();
      }

      if (error instanceof ApplicationError) {
        throw error;
      }

      throw new LocationUpdateError(error);
    }
  }

  private async validateHierarchyChange(
    locationId: string,
    payload: UpdateLocation,
    transaction: Transaction,
  ): Promise<void> {
    const parentProvided = payload.parent_location_id !== undefined;
    const typeProvided = payload.type !== undefined;
    const countryProvided = payload.country_code !== undefined;

    if (parentProvided) {
      const parentId = payload.parent_location_id ?? null;

      if (parentId === null) {
        const existing = typeProvided
          ? undefined
          : await this.loadExistingLocation(locationId, transaction);
        const effectiveType = payload.type ?? existing?.type;

        if (!effectiveType) {
          throw new LocationNotFoundError();
        }

        this.validateHierarchy(effectiveType, false);
        return;
      }

      const parent = await this.getLocationsService.getOneLocation(
        parentId,
        transaction,
      );

      if (!parent) {
        throw new LocationNotFoundError(
          "The requested parent location was not found.",
        );
      }

      await this.ensureNotDescendant(locationId, parent, transaction);

      const existing =
        !typeProvided || !countryProvided
          ? await this.loadExistingLocation(locationId, transaction)
          : undefined;
      const effectiveType = payload.type ?? existing?.type;

      if (!effectiveType) {
        throw new LocationNotFoundError();
      }

      this.validateHierarchy(effectiveType, true, parent.type);

      const effectiveCountryCode =
        payload.country_code ?? existing?.country_code;

      if (!effectiveCountryCode) {
        throw new LocationNotFoundError();
      }

      if (
        effectiveCountryCode.toUpperCase() !==
        parent.country_code.toUpperCase()
      ) {
        throw new LocationCountryCodeMismatchError();
      }

      return;
    }

    if (!typeProvided) {
      return;
    }

    const requestedType = payload.type;

    if (!requestedType) {
      return;
    }

    const existing = await this.loadExistingLocation(locationId, transaction);
    const existingParentId = existing.parent_location?.id ?? null;

    if (!existingParentId) {
      this.validateHierarchy(requestedType, false);
      return;
    }

    const parent = await this.getLocationsService.getOneLocation(
      existingParentId,
      transaction,
    );

    if (!parent) {
      throw new LocationNotFoundError(
        "The requested parent location was not found.",
      );
    }

    this.validateHierarchy(requestedType, true, parent.type);
  }

  private async loadExistingLocation(
    locationId: string,
    transaction: Transaction,
  ): Promise<GetLocationSchema> {
    const existing = await this.getLocationsService.getOneLocation(
      locationId,
      transaction,
    );

    if (!existing) {
      throw new LocationNotFoundError();
    }

    return existing;
  }

  private async ensureNotDescendant(
    locationId: string,
    parent: GetLocationSchema,
    transaction: Transaction,
  ): Promise<void> {
    const visited = new Set<string>([parent.id]);
    let ancestorId = parent.parent_location?.id ?? null;

    while (ancestorId) {
      if (ancestorId === locationId) {
        throw new InvalidLocationHierarchyError(
          "A location cannot be moved under one of its descendants.",
        );
      }

      if (visited.has(ancestorId)) {
        return;
      }

      visited.add(ancestorId);

      const ancestor = await this.getLocationsService.getOneLocation(
        ancestorId,
        transaction,
      );

      if (!ancestor) {
        return;
      }

      ancestorId = ancestor.parent_location?.id ?? null;
    }
  }

  private validateHierarchy(
    type: string,
    hasParent: boolean,
    parentType?: string,
  ): void {
    if (type === "country" && hasParent) {
      throw new InvalidLocationHierarchyError(
        "A country location cannot have a parent location.",
      );
    }

    if (type !== "country" && !hasParent) {
      throw new InvalidLocationHierarchyError(
        `A ${type} location requires a parent location.`,
      );
    }

    if (hasParent && parentType) {
      const allowedParents = ALLOWED_PARENT_TYPES[type] ?? [];

      if (!allowedParents.includes(parentType)) {
        throw new InvalidLocationHierarchyError(
          `A ${type} location cannot be a child of a ${parentType} location.`,
        );
      }
    }
  }
}
