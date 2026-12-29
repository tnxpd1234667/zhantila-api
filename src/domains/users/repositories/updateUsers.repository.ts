import type { Transaction } from "sequelize";
import { PlatformUserRoles } from "../../../Infrastructure/postgres-sequelize/models/PlatformUserRoles";
import {
  Users,
  type UsersAttributes,
} from "../../../Infrastructure/postgres-sequelize/models/Users";
import type { UpdateUserData } from "../types/updateUsers.type";

export class UserUpdateRepository {
  async updateUser(
    payload: UpdateUserData,
    transaction: Transaction,
  ): Promise<Users | null> {
    const user = await Users.findByPk(payload.userId, { transaction });

    if (!user) {
      return null;
    }

    const changes: Partial<UsersAttributes> = {};

    if (payload.displayName !== undefined) {
      changes.displayName = payload.displayName;
    }

    if (payload.locationId !== undefined) {
      changes.locationId = payload.locationId;
    }
    if (payload.locationPreference !== undefined) {
      changes.locationPreference = payload.locationPreference;
    }

    await user.update(changes, { transaction });

    return user;
  }

  async updateUserRole(
    userRoleId: string,
    newRoleId: string,
    transaction: Transaction,
  ): Promise<PlatformUserRoles | null> {
    const userRole = await PlatformUserRoles.findByPk(userRoleId, {
      transaction,
    });

    if (!userRole) {
      return null;
    }

    await userRole.update({ roleId: newRoleId }, { transaction });

    return userRole;
  }
}
