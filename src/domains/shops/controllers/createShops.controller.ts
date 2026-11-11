import type { NextFunction, Request, Response } from "express";
import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";
import type { Response as ApiResponse } from "../../../shared/types/response";
import { UnauthorizedError } from "../../users/errors/user.errors";
import {
  createShopResponse,
  type CreateShopResponse,
} from "../response-schemas/createShops.schema";
import type { CreateShop } from "../request-schemas/createShop.schema";
import type { CreateShopsService } from "../services/createShops.service";
import type { CreateShopResult } from "../types/createShop.type";

export class CreateShopsController {
  constructor(private readonly createShopsService: CreateShopsService) {}

  async createShop(
    req: Request,
    res: Response<ApiResponse<CreateShopResponse>>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const userId = req.user?.userId ?? req.user?.id;

      if (!userId) {
        throw new UnauthorizedError();
      }

      const body = req.validated?.body as CreateShop | undefined;

      if (!body) {
        throw new ApplicationError("Invalid request body.", {
          statusCode: 400,
          code: "INVALID_BODY",
        });
      }

      const shop = await this.createShopsService.createShop(
        userId,
        body,
        undefined,
        false,
      );

      res.status(201).json({
        success: true,
        message: "Shop created successfully.",
        data: this.toCreateShopResponse(shop),
      });
    } catch (error) {
      next(error);
    }
  }

  private toCreateShopResponse(shop: CreateShopResult): CreateShopResponse {
    const response = {
      id: shop.id,
      display_name: shop.displayName,
      status: shop.status,
      is_closed: shop.isClosed,
      owner_id: shop.ownerId,
      created_at: shop.createdAt,
      updated_at: shop.updatedAt,
      ...(shop.description !== null && shop.description !== undefined
        ? { description: shop.description }
        : {}),
      ...(shop.deletedAt !== null && shop.deletedAt !== undefined
        ? { deleted_at: shop.deletedAt }
        : {}),
    };

    return createShopResponse.parse(response);
  }
}
