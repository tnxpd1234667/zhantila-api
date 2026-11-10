import { Transaction } from "sequelize";
import type { GetPermissionService } from "../../../cross-cutting/authorization/service/getPermission.service";
import type { PaginationResponse } from "../../../shared/types/pagination";
import {
  ForbiddenError,
  UnauthorizedError,
  UserNotFoundError,
} from "../errors/user.errors";
import type { GetUsersRepository } from "../repositories/getUsers.repository";
import type {
  GetAllUsersParams,
  UserWithRoleIds,
} from "../types/getUsers.type";

export class GetUsersService {
  constructor(
    private readonly getUsersRepository: GetUsersRepository,
    private readonly getPermissionService: GetPermissionService,
  ) {}

  async getOneUser(
    userId: string,
    paramUserId: string,
    getDeletedUsers = false,
    isSelf = false,
    transaction?: Transaction
  ): Promise<UserWithRoleIds> {
    if (!userId) {
      throw new UnauthorizedError();
    }

    const permissionName = isSelf ? "user.read_self" : "user.read_one";

    const authorized = await this.getPermissionService.getPermission(
      userId,
      permissionName,
    );

    if (!authorized) {
      throw new ForbiddenError();
    }

    const user = await this.getUsersRepository.getOneUser(
      paramUserId,
      getDeletedUsers,
      transaction
    );

    if (!user) {
      throw new UserNotFoundError();
    }

    return user;
  }

  async getAllUsers(
    userId: string,
    params: GetAllUsersParams,
    transaction?: Transaction
  ): Promise<PaginationResponse<UserWithRoleIds>> {
    if (!userId) {
      throw new UnauthorizedError();
    }

    const authorized = await this.getPermissionService.getPermission(
      userId,
      "user.read_all",
    );

    if (!authorized) {
      throw new ForbiddenError();
    }

    return this.getUsersRepository.getAllUsers(params, transaction);
  }
}
