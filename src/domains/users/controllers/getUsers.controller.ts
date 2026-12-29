import type { NextFunction, Request, Response } from "express";
import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";
import type { Response as ApiResponse } from "../../../shared/types/response";
import { UnauthorizedError } from "../errors/user.errors";
import type {
  GetAllUsers as GetAllUsersRequest,
  GetOneUser as GetOneUserRequest,
} from "../request-schemas/getUsers.schema";
import type {
  GetAllUsers as GetAllUsersResponse,
  GetOneUser as GetOneUserResponse,
} from "../response-schemas/getUsers.schema";
import type { GetUsersService } from "../services/getUsers.service";
import type { UserWithRoleIds } from "../types/getUsers.type";

export class GetUsersController {
  constructor(private readonly getUsersService: GetUsersService) {}

  async getSelf(
    req: Request,
    res: Response<ApiResponse<GetOneUserResponse>>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const userId = req.user?.userId ?? req.user?.id;

      if (!userId) {
        throw new UnauthorizedError();
      }

      const user = await this.getUsersService.getOneUser(
        userId,
        userId,
        false,
        true,
      );

      res.status(200).json({
        success: true,
        message: "User retrieved successfully.",
        data: {
          ...this.toGetOneUserResponse(user),
          location_preference: user.locationPreference ?? null,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async getOneUser(
    req: Request,
    res: Response<ApiResponse<GetOneUserResponse>>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const params = req.validated?.params as
        | GetOneUserRequest
        | undefined;
      const query = req.validated?.query as
        | Pick<GetOneUserRequest, "getDeletedUsers">
        | undefined;

      const actorUserId = req.user?.userId ?? req.user?.id;

      if (!actorUserId) {
        throw new UnauthorizedError();
      }

      const rawUserId = req.params.id;
      const paramUserId =
        params?.id ?? (Array.isArray(rawUserId) ? rawUserId[0] : rawUserId);
      const getDeletedUsers = query?.getDeletedUsers ?? false;

      if (!paramUserId) {
        throw new ApplicationError("Invalid user id.", {
          statusCode: 400,
          code: "INVALID_USER_ID",
        });
      }

      const user = await this.getUsersService.getOneUser(
        actorUserId,
        paramUserId,
        getDeletedUsers,
        false,
      );

      res.status(200).json({
        success: true,
        message: "User retrieved successfully.",
        data: this.toGetOneUserResponse(user),
      });
    } catch (error) {
      next(error);
    }
  }

  async getAllUsers(
    req: Request,
    res: Response<ApiResponse<GetAllUsersResponse>>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const query = req.validated?.query as GetAllUsersRequest | undefined;

      const actorUserId = req.user?.userId ?? req.user?.id;

      if (!actorUserId) {
        throw new UnauthorizedError();
      }

      if (!query) {
        throw new ApplicationError("Invalid request query.", {
          statusCode: 400,
          code: "INVALID_QUERY",
        });
      }

      const result = await this.getUsersService.getAllUsers(
        actorUserId,
        query,
      );

      res.status(200).json({
        success: true,
        message: "Users retrieved successfully.",
        data: {
          data: result.data.map((user) => this.toGetOneUserResponse(user)),
          meta: result.meta,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  private toGetOneUserResponse(user: UserWithRoleIds): GetOneUserResponse {
    return {
      id: user.id,
      keycloak_subject: user.keycloakSubject,
      email: user.email,
      display_name: user.displayName,
      ref_code: user.refCode,
      location_id: user.locationId,
      userRoleIds: user.userRoleIds,
      created_at: user.createdAt,
      updated_at: user.updatedAt,
    };
  }
}
