import { Op, Transaction, type WhereOptions } from "sequelize";
import type { Sequelize } from "sequelize-typescript";
import type { PaginationResponse } from "../../../shared/types/pagination";
import { PlatformUserRoles } from "../../../Infrastructure/postgres-sequelize/models/PlatformUserRoles";
import {
  Users,
  type UsersAttributes,
} from "../../../Infrastructure/postgres-sequelize/models/Users";
import type {
  GetAllUsersParams,
  UserWithRoleIds,
} from "../types/getUsers.type";
import type { PublicUserProfile } from "../types/PublicUserProfile";

export class GetUsersRepository {
  constructor(private readonly sequelize: Sequelize) {}

  async getOneUser(
    userId: string,
    getDeletedUsers = false,
    transaction?: Transaction
  ): Promise<UserWithRoleIds | null> {
    const where: WhereOptions<UsersAttributes> = { id: userId };

    if (!getDeletedUsers) {
      where.deletedAt = null;
    }

    const user = await Users.findOne({
      where,
      include: [
        {
          model: PlatformUserRoles,
          as: "platformUserRoles",
          required: false,
        },
      ],
      transaction
    });

    return user ? this.withRoleIds(user) : null;
  }

  async getAllUsers(
    params: GetAllUsersParams, transaction?: Transaction
  ): Promise<PaginationResponse<UserWithRoleIds>> {
    const { page, limit, search, order, location_id, getDeletedUsers } = params;

    const searchTerm = search?.trim();
    const term = searchTerm ? `%${searchTerm}%` : undefined;

    const where: WhereOptions<UsersAttributes> = {
      ...(getDeletedUsers ? {} : { deletedAt: null }),
      ...(location_id ? { locationId: location_id } : {}),
      ...(term
        ? {
            [Op.or]: [
              { displayName: { [Op.iLike]: term } },
              { email: { [Op.iLike]: term } },
            ],
          }
        : {}),
    };

    const { rows, count } = await Users.findAndCountAll({
      where,
      include: [
        {
          model: PlatformUserRoles,
          as: "platformUserRoles",
          required: false,
        },
      ],
      distinct: true,
      order: [["createdAt", order === "asc" ? "ASC" : "DESC"]],
      limit,
      offset: (page - 1) * limit,
      transaction
    });

    return {
      data: rows.map((user) => this.withRoleIds(user)),
      meta: {
        page,
        limit,
        total: count,
      },
    };
  }

  async getPublicProfileByIds(
    userIds: string[],
    transaction?: Transaction,
  ): Promise<PublicUserProfile[]> {
    if (userIds.length === 0) {
      return [];
    }

    const users = await Users.findAll({
      where: { id: { [Op.in]: userIds } },
      attributes: ["id", "displayName"],
      transaction,
    });

    return users.map((user) => ({
      id: user.id,
      display_name: user.displayName,
    }));
  }

  private withRoleIds(user: Users): UserWithRoleIds {
    return Object.assign(user, {
      userRoleIds: (user.platformUserRoles ?? []).map(
        (userRole) => userRole.id,
      ),
    });
  }
}
