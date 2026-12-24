import type { NextFunction, Request, Response } from "express";
import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";
import type { GetOneCategory } from "../request-schemas/getCategories.schema";
import type { GetOneCategoryResponse } from "../response-schemas/getCategories.schema";
import type { GetCategoriesService } from "../services/getCategories.service";

export class GetCategoriesController {
  constructor(
    private readonly getCategoriesService: GetCategoriesService,
  ) {}

  async getOneCategory(
    req: Request,
    res: Response<GetOneCategoryResponse>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const params = req.validated?.params as
        | Pick<GetOneCategory, "id">
        | undefined;
      const rawCategoryId = req.params.id;
      const categoryId =
        params?.id ??
        (Array.isArray(rawCategoryId) ? rawCategoryId[0] : rawCategoryId);

      if (!categoryId) {
        throw new ApplicationError("Invalid category id.", {
          statusCode: 400,
          code: "INVALID_CATEGORY_ID",
        });
      }

      const category = await this.getCategoriesService.getOneCategory(
        categoryId,
      );

      res.status(200).json({
        success: true,
        message: "category selected successfully",
        data: category,
      });
    } catch (error) {
      next(error);
    }
  }
}
