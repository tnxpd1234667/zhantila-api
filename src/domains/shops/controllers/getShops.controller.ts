import type { NextFunction, Request, Response } from "express";
import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";
import type { Response as ApiResponse } from "../../../shared/types/response";
import { UnauthorizedError } from "../../users/errors/user.errors";
import type {
  GetAllShops as GetAllShopsRequest,
  GetOneShop as GetOneShopRequest,
} from "../request-schemas/getShops.schema";
import type {
  GetAllShopsResponse,
  GetOneShopResponse,
} from "../response-schemas/getShops.schema";
import type { GetShopsService } from "../services/getShops.service";
import type { GetAllShopsParams } from "../types/getShops.type";

export class GetShopsController {
  constructor(private readonly getShopsService: GetShopsService) {}

  async getOneShop(
    req: Request,
    res: Response<ApiResponse<GetOneShopResponse>>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const userId = req.user?.userId ?? req.user?.id;

      if (!userId) {
        throw new UnauthorizedError();
      }

      const params = req.validated?.params as
        | Pick<GetOneShopRequest, "id">
        | undefined;
      const query = req.validated?.query as
        | Pick<GetOneShopRequest, "getDeletedShops">
        | undefined;

      const rawShopId = req.params.id;
      const shopId =
        params?.id ?? (Array.isArray(rawShopId) ? rawShopId[0] : rawShopId);
      const getDeletedShops = query?.getDeletedShops ?? false;

      if (!shopId) {
        throw new ApplicationError("Invalid shop id.", {
          statusCode: 400,
          code: "INVALID_SHOP_ID",
        });
      }

      const shop = await this.getShopsService.getOneShop(
        userId,
        shopId,
        getDeletedShops,
      );

      res.status(200).json({
        success: true,
        message: "Shop retrieved successfully.",
        data: shop,
      });
    } catch (error) {
      next(error);
    }
  }

  async getAllShops(
    req: Request,
    res: Response<ApiResponse<GetAllShopsResponse>>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const query = req.validated?.query as GetAllShopsRequest | undefined;

      if (!query) {
        throw new ApplicationError("Invalid request query.", {
          statusCode: 400,
          code: "INVALID_QUERY",
        });
      }

      const params: GetAllShopsParams = {
        limit: query.limit,
        page: query.page,
        order: query.order,
        ...(query.owner_id !== undefined ? { ownerId: query.owner_id } : {}),
        ...(query.status !== undefined ? { status: query.status } : {}),
        ...(query.is_closed !== undefined
          ? { isClosed: query.is_closed }
          : {}),
      };

      const shops = await this.getShopsService.getAllShops(params);

      res.status(200).json({
        success: true,
        message: "Shops retrieved successfully.",
        data: shops,
      });
    } catch (error) {
      next(error);
    }
  }
}
