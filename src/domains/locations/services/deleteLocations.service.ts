import type { Transaction } from "sequelize";
import type { Sequelize } from "sequelize-typescript";
import type { GetPermissionService } from "../../../cross-cutting/authorization/service/getPermission.service";
import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";
import {
  ForbiddenError,
  UnauthorizedError,
} from "../../users/errors/user.errors";
import { LocationDeletionError } from "../errors/location.errors";
import type { DeleteLocationsRepository } from "../repositories/deleteLocations.repository";

export class DeleteLocationsService {
  constructor(
    private readonly getPermissionService: GetPermissionService,
    private readonly deleteLocationsRepository: DeleteLocationsRepository,
    private readonly sequelize: Sequelize,
  ) {}

  async deleteLocation(
    userId: string,
    locationId: string,
    transaction?: Transaction,
  ): Promise<boolean> {
    if (!userId) {
      throw new UnauthorizedError();
    }

    const authorized = await this.getPermissionService.getPermission(
      userId,
      "location.delete",
    );

    if (!authorized) {
      throw new ForbiddenError();
    }

    const ownsTransaction = !transaction;
    const activeTransaction =
      transaction ?? (await this.sequelize.transaction());
    let transactionCommitted = false;

    try {
      const deleted = await this.deleteLocationsRepository.deleteLocation(
        locationId,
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

      throw new LocationDeletionError(error);
    }
  }
}
