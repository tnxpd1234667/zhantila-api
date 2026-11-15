import type { NextFunction, Request, Response } from "express";
import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";
import type { Response as ApiResponse } from "../../../shared/types/response";
import { UnauthorizedError } from "../../users/errors/user.errors";
import type { GetOneShop } from "../request-schemas/getShops.schema";
import type { UpdateShop } from "../request-schemas/updateShops.schema";
import type { UpdateShopResponse } from "../response-schemas/updateShops.schema";
import type { UpdateShopsService } from "../services/updateShops.service";

export class UpdateShopsController {
  constructor(private readonly updateShopsService: UpdateShopsService) {}

  async updateShop(
    req: Request,
    res: Response<ApiResponse<UpdateShopResponse>>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const userId = req.user?.userId ?? req.user?.id;

      if (!userId) {
        throw new UnauthorizedError();
      }

      const params = req.validated?.params as
        | Pick<GetOneShop, "id">
        | undefined;
      const rawShopId = req.params.id;
      const shopId =
        params?.id ?? (Array.isArray(rawShopId) ? rawShopId[0] : rawShopId);

      if (!shopId) {
        throw new ApplicationError("Invalid shop id.", {
          statusCode: 400,
          code: "INVALID_SHOP_ID",
        });
      }

      const body = req.validated?.body as UpdateShop | undefined;

      if (!body) {
        throw new ApplicationError("Invalid request body.", {
          statusCode: 400,
          code: "INVALID_BODY",
        });
      }

      const shop = await this.updateShopsService.updateShop(
        userId,
        shopId,
        body,
      );

      res.status(200).json({
        success: true,
        message: "Shop updated successfully.",
        data: shop,
      });
    } catch (error) {
      next(error);
    }
  }
}
