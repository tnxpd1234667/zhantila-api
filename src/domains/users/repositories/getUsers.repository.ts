import { Op, type WhereOptions } from "sequelize";
import type { Sequelize } from "sequelize-typescript";
import type { PaginationResponse } from "../../../shared/types/pagination";
import {
  Users,
  type UsersAttributes,
} from "../../../Infrastructure/postgres-sequelize/models/Users";
import type { GetAllUsersParams } from "../types/getUsers.type";

export class GetUsersRepository {
  constructor(private readonly sequelize: Sequelize) {}

  async getOneUser(
    userId: string,
    getDeletedUsers = false,
  ): Promise<Users | null> {
    const where: WhereOptions<UsersAttributes> = { id: userId };

    if (!getDeletedUsers) {
      where.deletedAt = null;
    }

    return Users.findOne({ where });
  }

  async getAllUsers(
    params: GetAllUsersParams,
  ): Promise<PaginationResponse<Users>> {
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
      order: [["createdAt", order === "asc" ? "ASC" : "DESC"]],
      limit,
      offset: (page - 1) * limit,
    });

    return {
      data: rows,
      meta: {
        page,
        limit,
        total: count,
      },
    };
  }
}
