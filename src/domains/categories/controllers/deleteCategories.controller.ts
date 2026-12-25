import type { NextFunction, Request, Response } from "express";
import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";
import { UnauthorizedError } from "../../users/errors/user.errors";
import type { DeleteCategory } from "../request-schemas/deleteCategories.schema";
import type { DeleteCategoryResponse } from "../response-schemas/deleteCategories.schema";
import type { DeleteCategoriesService } from "../services/deleteCategories.service";

export class DeleteCategoriesController {
  constructor(private readonly deleteCategoriesService: DeleteCategoriesService) {}

  async deleteCategory(
    req: Request,
    res: Response<DeleteCategoryResponse>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const userId = req.user?.userId ?? req.user?.id;
      if (!userId) {
        throw new UnauthorizedError();
      }

      const params = req.validated?.params as DeleteCategory | undefined;
      const rawCategoryId = req.params.id;
      const categoryId =
        params?.id ?? (Array.isArray(rawCategoryId) ? rawCategoryId[0] : rawCategoryId);

      if (!categoryId) {
        throw new ApplicationError("Invalid category id.", {
          statusCode: 400,
          code: "INVALID_CATEGORY_ID",
        });
      }

      await this.deleteCategoriesService.deleteCategory(userId, categoryId);

      res.status(200).json({
        success: true,
        message: "category removed successfully",
      });
    } catch (error) {
      next(error);
    }
  }
}
