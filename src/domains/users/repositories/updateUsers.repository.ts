import type { Transaction } from "sequelize";
import { PlatformUserRoles } from "../../../Infrastructure/postgres-sequelize/models/PlatformUserRoles";
import {
  Users,
  type UsersAttributes,
} from "../../../Infrastructure/postgres-sequelize/models/Users";
import {
  UserNotFoundError,
  UserRoleAssignmentNotFoundError,
} from "../errors/user.errors";
import type { UpdateUserData } from "../types/updateUsers.type";

export class UserUpdateRepository {
  async updateUser(
    payload: UpdateUserData,
    transaction: Transaction,
  ): Promise<Users> {
    const user = await Users.findByPk(payload.userId, { transaction });

    if (!user) {
      throw new UserNotFoundError();
    }

    const changes: Partial<UsersAttributes> = {};

    if (payload.displayName !== undefined) {
      changes.displayName = payload.displayName;
    }

    if (payload.locationId !== undefined) {
      changes.locationId = payload.locationId;
    }

    await user.update(changes, { transaction });

    return user;
  }

  async updateUserRole(
    userRoleId: string,
    newRoleId: string,
    transaction: Transaction,
  ): Promise<PlatformUserRoles> {
    const userRole = await PlatformUserRoles.findByPk(userRoleId, {
      transaction,
    });

    if (!userRole) {
      throw new UserRoleAssignmentNotFoundError();
    }

    await userRole.update({ roleId: newRoleId }, { transaction });

    return userRole;
  }
}
