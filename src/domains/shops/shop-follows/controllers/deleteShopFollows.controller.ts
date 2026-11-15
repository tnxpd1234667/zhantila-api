import type { NextFunction, Request, Response } from "express";
import { ApplicationError } from "../../../../cross-cutting/error_handling/application-error";
import type { Response as ApiResponse } from "../../../../shared/types/response";
import { UnauthorizedError } from "../../../users/errors/user.errors";
import type { DeleteShopFollow } from "../request-schemas/deleteShopFollows.schema";
import type { DeleteShopFollowResponse } from "../response-schemas/deleteShopFollows.schema";
import type { DeleteShopFollowsService } from "../services/deleteShopFollows.service";

export class DeleteShopFollowsController {
  constructor(
    private readonly deleteShopFollowsService: DeleteShopFollowsService,
  ) {}

  async removeShopFollow(
    req: Request,
    res: Response<ApiResponse<DeleteShopFollowResponse>>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const userId = req.user?.userId ?? req.user?.id;

      if (!userId) {
        throw new UnauthorizedError();
      }

      const params = req.validated?.params as DeleteShopFollow | undefined;
      const rawShopId = req.params.shop_id;
      const shopId =
        params?.shop_id ??
        (Array.isArray(rawShopId) ? rawShopId[0] : rawShopId);

      if (!shopId) {
        throw new ApplicationError("Invalid shop id.", {
          statusCode: 400,
          code: "INVALID_SHOP_ID",
        });
      }

      const deleted =
        await this.deleteShopFollowsService.removeShopFollow(userId, shopId);

      res.status(200).json({
        success: true,
        message: "Shop unfollowed successfully.",
        data: deleted,
      });
    } catch (error) {
      next(error);
    }
  }
}
