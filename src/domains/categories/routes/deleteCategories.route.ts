import { Router, type RequestHandler } from "express";
import { validate } from "../../../cross-cutting/Validator/validator";
import type { DeleteCategoriesController } from "../controllers/deleteCategories.controller";
import { deleteCategorySchema } from "../request-schemas/deleteCategories.schema";

export function createDeleteCategoriesRoutes(
  deleteCategoriesController: DeleteCategoriesController,
  authenticate: RequestHandler,
): Router {
  const router = Router();

  router.delete(
    "/delete/:id",
    authenticate,
    validate({ params: deleteCategorySchema }),
    (req, res, next) => {
      void deleteCategoriesController.deleteCategory(req, res, next);
    },
  );

  return router;
}
