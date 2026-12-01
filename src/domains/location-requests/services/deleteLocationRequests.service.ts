import type { Transaction } from "sequelize";
import type { Sequelize } from "sequelize-typescript";
import type { GetPermissionService } from "../../../cross-cutting/authorization/service/getPermission.service";
import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";
import {
  ForbiddenError,
  UnauthorizedError,
} from "../../users/errors/user.errors";
import {
  LocationRequestDeletionError,
} from "../errors/locationRequest.errors";
import type { GetLocationRequestsService } from "./getLocationRequests.service";
import type { DeleteLocationRequestsRepository } from "../repositories/deleteLocationRequests.repository";

export class DeleteLocationRequestsService {
  constructor(
    private readonly getPermissionService: GetPermissionService,
    private readonly getLocationRequestsService: GetLocationRequestsService,
    private readonly deleteLocationRequestsRepository: DeleteLocationRequestsRepository,
    private readonly sequelize: Sequelize,
  ) {}

  async deleteLocationRequest(
    userId: string,
    locationRequestId: string,
    transaction?: Transaction,
  ): Promise<boolean> {
    if (!userId) {
      throw new UnauthorizedError();
    }

    const isDeleteAny = await this.getPermissionService.getPermission(
      userId,
      "location_request.delete",
    );

    const ownsTransaction = !transaction;
    const activeTransaction =
      transaction ?? (await this.sequelize.transaction());
    let transactionCommitted = false;

    try {
      if (!isDeleteAny) {
        const locationRequest =
          await this.getLocationRequestsService.getOneLocationRequest(
            userId,
            locationRequestId,
            activeTransaction,
          );

        if (
          !locationRequest.requested_by_user_id ||
          locationRequest.requested_by_user_id !== userId
        ) {
          throw new ForbiddenError();
        }

        const canDeleteSelf = await this.getPermissionService.getPermission(
          userId,
          "location_request.delete_self",
        );

        if (!canDeleteSelf) {
          throw new ForbiddenError();
        }
      }

      const deleted =
        await this.deleteLocationRequestsRepository.deleteLocationRequest(
          locationRequestId,
          activeTransaction,
        );

      if (ownsTransaction) {
        await activeTransaction.commit();
        transactionCommitted = true;
      }

      return deleted;
    } catch (error) {
      if (ownsTransaction && !transactionCommitted) {
        await activeTransaction.rollback();
      }

      if (error instanceof ApplicationError) {
        throw error;
      }

      throw new LocationRequestDeletionError(error);
    }
  }
}
