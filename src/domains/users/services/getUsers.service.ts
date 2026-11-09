import type { GetPermissionService } from "../../../cross-cutting/authorization/service/getPermission.service";
import type { PaginationResponse } from "../../../shared/types/pagination";
import type { Users } from "../../../Infrastructure/postgres-sequelize/models/Users";
import { ForbiddenError, UserNotFoundError } from "../errors/user.errors";
import type { GetUsersRepository } from "../repositories/getUsers.repository";
import type { GetAllUsersParams } from "../types/getUsers.type";

export class GetUsersService {
  constructor(
    private readonly getUsersRepository: GetUsersRepository,
    private readonly getPermissionService: GetPermissionService,
  ) {}

  async getOneUser(
    userId: string,
    getDeletedUsers = false,
    isSelf = false,
  ): Promise<Users> {
    const permissionName = isSelf ? "user.read_self" : "user.read_one";

    const authorized = await this.getPermissionService.getPermission(
      userId,
      permissionName,
    );

    if (!authorized) {
      throw new ForbiddenError();
    }

    const user = await this.getUsersRepository.getOneUser(
      userId,
      getDeletedUsers,
    );

    if (!user) {
      throw new UserNotFoundError();
    }

    return user;
  }

  async getAllUsers(
    params: GetAllUsersParams,
  ): Promise<PaginationResponse<Users>> {
    return this.getUsersRepository.getAllUsers(params);
  }
}
