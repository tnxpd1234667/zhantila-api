import type { Transaction } from "sequelize";
import type { Sequelize } from "sequelize-typescript";
import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";
import type { GetPermissionService } from "../../../cross-cutting/authorization/service/getPermission.service";
import {
  ForbiddenError,
  UnauthorizedError,
  UserDeletionError,
  UserRoleAssignmentNotFoundError,
  UserRoleDeletionError,
} from "../errors/user.errors";
import type { DeleteUserRepository } from "../repositories/deleteUser.repository";
import type { UserRepository } from "../repositories/user.repository";

export class DeleteUserService {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly deleteUserRepository: DeleteUserRepository,
    private readonly getPermissionService: GetPermissionService,
    private readonly sequelize: Sequelize,
  ) {}

  async deleteUser(
    userId: string,
    isSelf: boolean,
    paramUserId?: string,
    transaction?: Transaction,
  ): Promise<boolean> {
    if (!userId) {
      throw new UnauthorizedError();
    }

    let targetUserId = userId;

    if (!isSelf) {
      if (!paramUserId || typeof paramUserId !== "string") {
        throw new ApplicationError("Invalid user id.", {
          statusCode: 400,
          code: "INVALID_USER_ID",
        });
      }

      targetUserId = paramUserId;
    }

    const permissionName = isSelf ? "user.delete_self" : "user.delete";

    const authorized = await this.getPermissionService.getPermission(
      userId,
      permissionName,
    );

    if (!authorized) {
      throw new ForbiddenError();
    }

    const roleId = await this.userRepository.getUserPlatformRoleId(
      targetUserId,
    );

    if (!roleId) {
      throw new UserRoleAssignmentNotFoundError();
    }

    const ownsTransaction = !transaction;
    const activeTransaction =
      transaction ?? (await this.sequelize.transaction());
    let transactionCommitted = false;

    try {
      await this.deleteUserRecord(targetUserId, activeTransaction);
      await this.deleteUserRoleRecord(
        targetUserId,
        roleId,
        activeTransaction,
      );

      if (ownsTransaction) {
        await activeTransaction.commit();
        transactionCommitted = true;
      }

      return true;
    } catch (error) {
      if (ownsTransaction && !transactionCommitted) {
        await activeTransaction.rollback();
      }

      throw error;
    }
  }

  private async deleteUserRecord(
    targetUserId: string,
    transaction: Transaction,
  ): Promise<void> {
    let userDeleted: boolean;

    try {
      userDeleted = await this.deleteUserRepository.deleteUser(
        targetUserId,
        transaction,
      );
    } catch (error) {
      throw new UserDeletionError(error);
    }

    if (!userDeleted) {
      throw new UserDeletionError();
    }
  }

  private async deleteUserRoleRecord(
    targetUserId: string,
    roleId: string,
    transaction: Transaction,
  ): Promise<void> {
    let roleDeleted: boolean;

    try {
      roleDeleted = await this.deleteUserRepository.deleteUserRole(
        targetUserId,
        roleId,
        transaction,
      );
    } catch (error) {
      throw new UserRoleDeletionError(error);
    }

    if (!roleDeleted) {
      throw new UserRoleDeletionError();
    }
  }
}
