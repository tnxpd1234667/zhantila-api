import type { NextFunction, Request, Response } from "express";
import { ApplicationError } from "../../../../cross-cutting/error_handling/application-error";
import type { Response as ApiResponse } from "../../../../shared/types/response";
import type { PaginationResponse } from "../../../../shared/types/pagination";
import { UnauthorizedError } from "../../../users/errors/user.errors";
import type {
  GetShopFollowers,
  GetUserFollowing,
  IsFollowingShop,
} from "../request-schemas/getShopFollows.schema";
import type {
  GetShopFollowersResponse,
  GetUserFollowingResponse,
  IsFollowingShopResponse,
} from "../response-schemas/getShopFollows.schema";
import type { GetShopFollowingsService } from "../services/getShopFollowings.service";

export class GetShopFollowsController {
  constructor(
    private readonly getShopFollowingsService: GetShopFollowingsService,
  ) {}

  async getShopFollowers(
    req: Request,
    res: Response<ApiResponse<PaginationResponse<GetShopFollowersResponse>>>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const userId = req.user?.userId ?? req.user?.id;

      if (!userId) {
        throw new UnauthorizedError();
      }

      const query = req.validated?.query as GetShopFollowers | undefined;

      if (!query) {
        throw new ApplicationError("Invalid request query.", {
          statusCode: 400,
          code: "INVALID_QUERY",
        });
      }

      const result = await this.getShopFollowingsService.getShopFollowers(
        userId,
        {
          limit: query.limit,
          page: query.page,
          order: query.order,
          shopId: query.shop_id,
        },
      );

      res.status(200).json({
        success: true,
        message: "Shop followers retrieved successfully.",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async getUserFollowing(
    req: Request,
    res: Response<ApiResponse<PaginationResponse<GetUserFollowingResponse>>>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const userId = req.user?.userId ?? req.user?.id;

      if (!userId) {
        throw new UnauthorizedError();
      }

      const query = req.validated?.query as GetUserFollowing | undefined;

      if (!query) {
        throw new ApplicationError("Invalid request query.", {
          statusCode: 400,
          code: "INVALID_QUERY",
        });
      }

      const result = await this.getShopFollowingsService.getUserFollowing(
        userId,
        {
          limit: query.limit,
          page: query.page,
          order: query.order,
        },
      );

      res.status(200).json({
        success: true,
        message: "Followed shops retrieved successfully.",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async isUserFollowing(
    req: Request,
    res: Response<ApiResponse<IsFollowingShopResponse>>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const userId = req.user?.userId ?? req.user?.id;

      if (!userId) {
        throw new UnauthorizedError();
      }

      const query = req.validated?.query as IsFollowingShop | undefined;

      if (!query) {
        throw new ApplicationError("Invalid request query.", {
          statusCode: 400,
          code: "INVALID_QUERY",
        });
      }

      const isFollowing = await this.getShopFollowingsService.isUserFollowing(
        userId,
        query.shop_id,
      );

      res.status(200).json({
        success: true,
        message: "Follow status retrieved successfully.",
        data: isFollowing,
      });
    } catch (error) {
      next(error);
    }
  }
}
