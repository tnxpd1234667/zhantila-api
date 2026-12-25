import { Router, type RequestHandler } from "express";
import { validate } from "../../../cross-cutting/Validator/validator";
import type { UpdateCategoriesController } from "../controllers/updateCategories.controller";
import { getOneCategorySchema } from "../request-schemas/getCategories.schema";
import { updateCategorySchema } from "../request-schemas/updateCategories.schema";

export function createUpdateCategoriesRoutes(
  updateCategoriesController: UpdateCategoriesController,
  authenticate: RequestHandler,
): Router {
  const router = Router();

  router.patch(
    "/update/:id",
    authenticate,
    validate({ params: getOneCategorySchema, body: updateCategorySchema }),
    (req, res, next) => {
      void updateCategoriesController.updateCategory(req, res, next);
    },
  );

  return router;
}
