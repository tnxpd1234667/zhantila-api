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
import {
  LocationRequestNotFoundError,
  LocationRequestUpdateError,
} from "../errors/locationRequest.errors";
import type { GetLocationRequestsRepository } from "../repositories/getLocationRequests.repository";
import type { UpdateLocationRequestsRepository } from "../repositories/updateLocationRequests.repository";
import type { UpdateLocationRequest } from "../request-schemas/updateLocationRequests.schema";
import type { UpdateLocationRequestResponse } from "../response-schemas/updateLocationRequests.schema";

export class UpdateLocationRequestsService {
  constructor(
    private readonly getPermissionService: GetPermissionService,
    private readonly getLocationsService: GetLocationsService,
    private readonly getLocationRequestsRepository: GetLocationRequestsRepository,
    private readonly updateLocationRequestsRepository: UpdateLocationRequestsRepository,
    private readonly sequelize: Sequelize,
  ) {}

  async updateLocationRequest(
    userId: string,
    locationRequestId: string,
    payload: UpdateLocationRequest,
    transaction?: Transaction,
  ): Promise<UpdateLocationRequestResponse> {
    if (!userId) {
      throw new UnauthorizedError();
    }

    const isUpdateAny = await this.getPermissionService.getPermission(
      userId,
      "location_request.update",
    );

    if (!isUpdateAny) {
      if (payload.status !== undefined) {
        throw new ForbiddenError(
          "You do not have permission to change the request status.",
        );
      }

      const canUpdateSelf = await this.getPermissionService.getPermission(
        userId,
        "location_request.update_self",
      );

      if (!canUpdateSelf) {
        throw new ForbiddenError();
      }
    }

    const ownsTransaction = !transaction;
    const activeTransaction =
      transaction ?? (await this.sequelize.transaction());
    let transactionCommitted = false;

    try {
      const existing =
        await this.getLocationRequestsRepository.getOneLocationRequest(
          locationRequestId,
          activeTransaction,
        );

      if (!existing) {
        throw new LocationRequestNotFoundError();
      }

      if (
        !isUpdateAny &&
        (!existing.requested_by_user_id ||
          existing.requested_by_user_id !== userId)
      ) {
        throw new ForbiddenError();
      }

      if (
        payload.parent_location_id !== undefined &&
        payload.parent_location_id !== null
      ) {
        const parent = await this.getLocationsService.getOneLocation(
          payload.parent_location_id,
          activeTransaction,
        );

        if (!parent) {
          throw new LocationNotFoundError(
            "The requested parent location was not found.",
          );
        }

        const effectiveCountryCode =
          payload.country_code ?? existing.country_code;

        if (
          parent.country_code.toUpperCase() !==
          effectiveCountryCode.toUpperCase()
        ) {
          throw new LocationCountryCodeMismatchError();
        }
      }

      const updatedRequest =
        await this.updateLocationRequestsRepository.updateLocationRequest(
          locationRequestId,
          payload,
          activeTransaction,
        );

      if (!updatedRequest) {
        throw new LocationRequestNotFoundError();
      }

      if (ownsTransaction) {
        await activeTransaction.commit();
        transactionCommitted = true;
      }

      return updatedRequest;
    } catch (error) {
      if (ownsTransaction && !transactionCommitted) {
        await activeTransaction.rollback();
      }

      if (error instanceof ApplicationError) {
        throw error;
      }

      throw new LocationRequestUpdateError(error);
    }
  }
}
