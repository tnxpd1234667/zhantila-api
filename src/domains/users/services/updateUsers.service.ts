import type { Transaction } from "sequelize";
import type { Sequelize } from "sequelize-typescript";
import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";
import type { GetPermissionService } from "../../../cross-cutting/authorization/service/getPermission.service";
import { RoleNotFoundError } from "../../../cross-cutting/authorization/errors/authorization.errors";
import type { PlatformUserRoles } from "../../../Infrastructure/postgres-sequelize/models/PlatformUserRoles";
import type { Users } from "../../../Infrastructure/postgres-sequelize/models/Users";
import {
  ForbiddenError,
  UnauthorizedError,
  UserNotFoundError,
  UserRoleAssignmentNotFoundError,
  UserRoleUpdateError,
  UserUpdateError,
} from "../errors/user.errors";
import type { UpdateUser } from "../request-schemas/updateUsers.schema";
import type { UserRepository } from "../repositories/user.repository";
import type { UserUpdateRepository } from "../repositories/updateUsers.repository";
import type { GetUsersService } from "./getUsers.service";

export class UpdateUsersService {
  constructor(
    private readonly getUsersService: GetUsersService,
    private readonly userUpdateRepository: UserUpdateRepository,
    private readonly userRepository: UserRepository,
    private readonly getPermissionService: GetPermissionService,
    private readonly sequelize: Sequelize,
  ) {}

  async updateUser(
    userId: string,
    updateUserPayload: UpdateUser,
    transaction?: Transaction,
  ): Promise<Users> {
    if (!userId) {
      throw new UnauthorizedError();
    }

    const authorized = await this.getPermissionService.getPermission(
      userId,
      "user.update_self",
    );

    if (!authorized) {
      throw new ForbiddenError();
    }

    const ownsTransaction = !transaction;
    const activeTransaction =
      transaction ?? (await this.sequelize.transaction());
    let transactionCommitted = false;

    try {
      await this.getUsersService.getOneUser(userId, userId, false, true);

      const updatedUser = await this.userUpdateRepository.updateUser(
        {
          userId,
          displayName: updateUserPayload.display_name,
          locationId: updateUserPayload.location_id,
          locationPreference: updateUserPayload.location_preference,
        },
        activeTransaction,
      );

      if (!updatedUser) {
        throw new UserNotFoundError();
      }

      if (ownsTransaction) {
        await activeTransaction.commit();
        transactionCommitted = true;
      }

      return updatedUser;
    } catch (error) {
      if (ownsTransaction && !transactionCommitted) {
        await activeTransaction.rollback();
      }

      if (error instanceof ApplicationError) {
        throw error;
      }

      throw new UserUpdateError(error);
    }
  }

  async updateUserRole(
    userId: string,
    paramUserId: string,
    oldRoleName: string,
    newRoleName: string,
    transaction?: Transaction,
  ): Promise<PlatformUserRoles> {
    if (!userId) {
      throw new UnauthorizedError();
    }

    const authorized = await this.getPermissionService.getPermission(
      userId,
      "user.role_change",
    );

    if (!authorized) {
      throw new ForbiddenError();
    }

    const actorRoleId =
      await this.userRepository.getUserPlatformRoleId(userId);

    if (!actorRoleId) {
      throw new UserRoleAssignmentNotFoundError();
    }

    const newRoleId = await this.userRepository.getRoleId(newRoleName);

    if (!newRoleId) {
      throw new RoleNotFoundError(
        `The platform role "${newRoleName}" was not found.`,
      );
    }

    const targetCurrentRoleId =
      await this.userRepository.getUserPlatformRoleId(paramUserId);

    if (!targetCurrentRoleId) {
      throw new UserRoleAssignmentNotFoundError();
    }

    const oldRoleId = await this.userRepository.getRoleId(oldRoleName);

    if (!oldRoleId) {
      throw new RoleNotFoundError(
        `The platform role "${oldRoleName}" was not found.`,
      );
    }

    if (targetCurrentRoleId !== oldRoleId) {
      throw new UserRoleAssignmentNotFoundError();
    }

    const userRoleId = await this.userRepository.getUserRole(
      paramUserId,
      targetCurrentRoleId,
    );

    if (!userRoleId) {
      throw new UserRoleAssignmentNotFoundError();
    }

    const hierarchyAuthorized =
      await this.getPermissionService.checkRoleHierarchy(
        actorRoleId,
        newRoleId,
        targetCurrentRoleId,
      );

    if (!hierarchyAuthorized) {
      throw new ForbiddenError();
    }

    const ownsTransaction = !transaction;
    const activeTransaction =
      transaction ?? (await this.sequelize.transaction());
    let transactionCommitted = false;

    try {
      const updatedUserRole =
        await this.userUpdateRepository.updateUserRole(
          userRoleId,
          newRoleId,
          activeTransaction,
        );

      if (!updatedUserRole) {
        throw new UserRoleAssignmentNotFoundError();
      }

      if (ownsTransaction) {
        await activeTransaction.commit();
        transactionCommitted = true;
      }

      return updatedUserRole;
    } catch (error) {
      if (ownsTransaction && !transactionCommitted) {
        await activeTransaction.rollback();
      }

      if (error instanceof ApplicationError) {
        throw error;
      }

      throw new UserRoleUpdateError(error);
    }
  }
}
