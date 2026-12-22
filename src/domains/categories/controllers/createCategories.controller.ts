import type { NextFunction, Request, Response } from "express";
import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";
import { UnauthorizedError } from "../../users/errors/user.errors";
import type { CreateCategory } from "../request-schemas/createCategories.schema";
import type { CreateCategoryResponse } from "../response-schemas/createCategories.schema";
import type { CreateCategoriesService } from "../services/createCategories.service";

export class CreateCategoriesController {
  constructor(
    private readonly createCategoriesService: CreateCategoriesService,
  ) {}

  async createCategory(
    req: Request,
    res: Response<CreateCategoryResponse>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const userId = req.user?.userId ?? req.user?.id;

      if (!userId) {
        throw new UnauthorizedError();
      }

      const body = req.validated?.body as CreateCategory | undefined;

      if (!body) {
        throw new ApplicationError("Invalid request body.", {
          statusCode: 400,
          code: "INVALID_BODY",
        });
      }

      const category = await this.createCategoriesService.createCategory(
        userId,
        body,
      );

      res.status(201).json({
        success: true,
        message: "category created successfully",
        data: category,
      });
    } catch (error) {
      next(error);
    }
  }
}
