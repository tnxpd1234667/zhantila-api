import type { Transaction } from "sequelize";
import type { Sequelize } from "sequelize-typescript";
import type { GetPermissionService } from "../../../cross-cutting/authorization/service/getPermission.service";
import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";
import {
  LocationCountryCodeMismatchError,
  LocationNotFoundError,
} from "../../locations/errors/location.errors";
import type { GetLocationsService } from "../../locations/services/getLocations.service";
import {
  ForbiddenError,
  UnauthorizedError,
} from "../../users/errors/user.errors";
import { LocationRequestCreationError } from "../errors/locationRequest.errors";
import type { CreateLocationRequestsRepository } from "../repositories/createLocationRequests.repository";
import type { CreateLocationRequest } from "../request-schemas/createLocationRequests.schema";
import type { CreateLocationRequestsResponse } from "../response-schemas/createLocationRequests.schema";

export class CreateLocationRequestsService {
  constructor(
    private readonly getPermissionService: GetPermissionService,
    private readonly getLocationsService: GetLocationsService,
    private readonly createLocationRequestsRepository: CreateLocationRequestsRepository,
    private readonly sequelize: Sequelize,
  ) {}

  async createLocationRequest(
    userId: string,
    payload: CreateLocationRequest,
    transaction?: Transaction,
  ): Promise<CreateLocationRequestsResponse> {
    if (!userId) {
      throw new UnauthorizedError();
    }

    const authorized = await this.getPermissionService.getPermission(
      userId,
      "location_request.create",
    );

    if (!authorized) {
      throw new ForbiddenError();
    }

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

        if (
          parent.country_code.toUpperCase() !==
          payload.country_code.toUpperCase()
        ) {
          throw new LocationCountryCodeMismatchError();
        }
      }

      const createdRequest =
        await this.createLocationRequestsRepository.createLocationRequest(
          {
            requested_name: payload.requested_name,
            requested_type: payload.requested_type,
            parent_location_id: payload.parent_location_id,
            country_code: payload.country_code,
            latitude: payload.latitude,
            longitude: payload.longitude,
            status: "pending",
            requested_by_user_id: userId,
          },
          activeTransaction,
        );

      if (ownsTransaction) {
        await activeTransaction.commit();
        transactionCommitted = true;
      }

      return createdRequest;
    } catch (error) {
      if (ownsTransaction && !transactionCommitted) {
        await activeTransaction.rollback();
      }

      if (error instanceof ApplicationError) {
        throw error;
      }

      throw new LocationRequestCreationError(error);
    }
  }
}
