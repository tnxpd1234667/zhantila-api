import type { NextFunction, Request, Response } from "express";
import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";
import type { Response as ApiResponse } from "../../../shared/types/response";
import { UnauthorizedError } from "../../users/errors/user.errors";
import type { GetOneShop } from "../request-schemas/getShops.schema";
import type { DeleteShopResponse } from "../response-schemas/deleteShops.schema";
import type { DeleteShopsService } from "../services/deleteShops.service";

export class DeleteShopsController {
  constructor(private readonly deleteShopsService: DeleteShopsService) {}

  async deleteShop(
    req: Request,
    res: Response<ApiResponse<DeleteShopResponse>>,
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

      const deleted = await this.deleteShopsService.deleteShop(
        userId,
        shopId,
      );

      res.status(200).json({
        success: true,
        message: "Shop deleted successfully.",
        data: { deleted },
      });
    } catch (error) {
      next(error);
    }
  }
}
