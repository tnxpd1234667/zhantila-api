import type { NextFunction, Request, Response } from "express";
import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";
import type { Response as ApiResponse } from "../../../shared/types/response";
import { UnauthorizedError } from "../errors/user.errors";
import type { GetOneUser } from "../request-schemas/getUsers.schema";
import type { DeleteUser as DeleteUserResponse } from "../response-schemas/deleteUser.schema";
import type { DeleteUserService } from "../services/deleteUser.service";

export class DeleteUserController {
  constructor(private readonly deleteUserService: DeleteUserService) {}

  async deleteSelf(
    req: Request,
    res: Response<ApiResponse<DeleteUserResponse>>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const userId = req.user?.userId ?? req.user?.id;

      if (!userId) {
        throw new UnauthorizedError();
      }

      const deleted = await this.deleteUserService.deleteUser(userId, true);

      res.status(200).json({
        success: true,
        message: "User deleted successfully.",
        data: { deleted },
      });
    } catch (error) {
      next(error);
    }
  }

  async deleteUser(
    req: Request,
    res: Response<ApiResponse<DeleteUserResponse>>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const userId = req.user?.userId ?? req.user?.id;

      if (!userId) {
        throw new UnauthorizedError();
      }

      const params = req.validated?.params as
        | Pick<GetOneUser, "id">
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

      const deleted = await this.deleteUserService.deleteUser(
        userId,
        false,
        paramUserId,
      );

      res.status(200).json({
        success: true,
        message: "User deleted successfully.",
        data: { deleted },
      });
    } catch (error) {
      next(error);
    }
  }
}
