import type { NextFunction, Request, Response } from "express";
import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";
import type { Response as ApiResponse } from "../../../shared/types/response";
import type { PlatformUserRoles } from "../../../Infrastructure/postgres-sequelize/models/PlatformUserRoles";
import type { Users } from "../../../Infrastructure/postgres-sequelize/models/Users";
import { UnauthorizedError } from "../errors/user.errors";
import type {
  UpdateUser as UpdateUserRequest,
  UpdateUserParams,
  UpdateUserRole as UpdateUserRoleRequest,
} from "../request-schemas/updateUsers.schema";
import type {
  UpdateUser as UpdateUserResponse,
  UpdateUserRole as UpdateUserRoleResponse,
} from "../response-schemas/updateUsers.schema";
import type { UpdateUsersService } from "../services/updateUsers.service";

export class UpdateUserController {
  constructor(private readonly updateUsersService: UpdateUsersService) {}

  async updateUser(
    req: Request,
    res: Response<ApiResponse<UpdateUserResponse>>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const userId = req.user?.userId ?? req.user?.id;

      if (!userId) {
        throw new UnauthorizedError();
      }

      const body = req.validated?.body as UpdateUserRequest | undefined;

      if (!body) {
        throw new ApplicationError("Invalid request body.", {
          statusCode: 400,
          code: "INVALID_BODY",
        });
      }

      const user = await this.updateUsersService.updateUser(userId, body);

      res.status(200).json({
        success: true,
        message: "User updated successfully.",
        data: this.toUpdateUserResponse(user),
      });
    } catch (error) {
      next(error);
    }
  }

  async updateUserRole(
    req: Request,
    res: Response<ApiResponse<UpdateUserRoleResponse>>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const userId = req.user?.userId ?? req.user?.id;

      if (!userId) {
        throw new UnauthorizedError();
      }

      const params = req.validated?.params as
        | UpdateUserParams
        | undefined;
      const rawUserId = req.params.id;
      const paramUserId =
        params?.id ?? (Array.isArray(rawUserId) ? rawUserId[0] : rawUserId);

      if (!paramUserId) {
        throw new ApplicationError("Invalid user id.", {
          statusCode: 400,
          code: "INVALID_USER_ID",
        });
      }

      const body = req.validated?.body as
        | UpdateUserRoleRequest
        | undefined;

      if (!body) {
        throw new ApplicationError("Invalid request body.", {
          statusCode: 400,
          code: "INVALID_BODY",
        });
      }

      const userRole = await this.updateUsersService.updateUserRole(
        userId,
        paramUserId,
        body.oldRoleName,
        body.newRoleName,
      );

      res.status(200).json({
        success: true,
        message: "User role updated successfully.",
        data: this.toUpdateUserRoleResponse(userRole),
      });
    } catch (error) {
      next(error);
    }
  }

  private toUpdateUserResponse(user: Users): UpdateUserResponse {
    return {
      id: user.id,
      display_name: user.displayName,
      location_id: user.locationId,
      location_preference: user.locationPreference ?? null,
      updated_at: user.updatedAt,
    };
  }

  private toUpdateUserRoleResponse(
    userRole: PlatformUserRoles,
  ): UpdateUserRoleResponse {
    return {
      user_role_id: userRole.id,
      role_id: userRole.roleId,
    };
  }
}
