import type { NextFunction, Request, Response } from "express";
import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";
import { UnauthorizedError } from "../../users/errors/user.errors";
import type { GetOneCategory } from "../request-schemas/getCategories.schema";
import type { UpdateCategory } from "../request-schemas/updateCategories.schema";
import type { UpdateCategoryResponse } from "../response-schemas/updateCategories.schema";
import type { UpdateCategoriesService } from "../services/updateCategories.service";

export class UpdateCategoriesController {
  constructor(private readonly updateCategoriesService: UpdateCategoriesService) {}

  async updateCategory(
    req: Request,
    res: Response<UpdateCategoryResponse>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const userId = req.user?.userId ?? req.user?.id;
      if (!userId) {
        throw new UnauthorizedError();
      }

      const params = req.validated?.params as Pick<GetOneCategory, "id"> | undefined;
      const rawCategoryId = req.params.id;
      const categoryId =
        params?.id ?? (Array.isArray(rawCategoryId) ? rawCategoryId[0] : rawCategoryId);

      if (!categoryId) {
        throw new ApplicationError("Invalid category id.", {
          statusCode: 400,
          code: "INVALID_CATEGORY_ID",
        });
      }

      const body = req.validated?.body as UpdateCategory | undefined;
      if (!body) {
        throw new ApplicationError("Invalid request body.", {
          statusCode: 400,
          code: "INVALID_BODY",
        });
      }

      const category = await this.updateCategoriesService.updateCategory(
        userId,
        categoryId,
        body,
      );

      res.status(200).json({
        success: true,
        message: "category updated successfully",
        data: category,
      });
    } catch (error) {
      next(error);
    }
  }
}
