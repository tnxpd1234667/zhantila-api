import type { NextFunction, Request, Response } from "express";
import { ApplicationError } from "../../../../cross-cutting/error_handling/application-error";
import type { Response as ApiResponse } from "../../../../shared/types/response";
import { UnauthorizedError } from "../../../users/errors/user.errors";
import type { FollowShop } from "../request-schemas/followShops.schema";
import type { FollowShopResponse } from "../response-schemas/followShops.schema";
import type { FollowShopsService } from "../services/followShops.service";

export class FollowShopsController {
  constructor(private readonly followShopsService: FollowShopsService) {}

  async followShop(
    req: Request,
    res: Response<ApiResponse<FollowShopResponse>>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const userId = req.user?.userId ?? req.user?.id;

      if (!userId) {
        throw new UnauthorizedError();
      }

      const body = req.validated?.body as FollowShop | undefined;

      if (!body) {
        throw new ApplicationError("Invalid request body.", {
          statusCode: 400,
          code: "INVALID_BODY",
        });
      }

      const follow = await this.followShopsService.followShop(
        userId,
        body.shop_id,
      );

      res.status(201).json({
        success: true,
        message: "Shop followed successfully.",
        data: follow,
      });
    } catch (error) {
      next(error);
    }
  }
}
