import { Router } from "express";
import { validate } from "../../../cross-cutting/Validator/validator";
import type { GetCategoriesController } from "../controllers/getCategories.controller";
import { getOneCategorySchema } from "../request-schemas/getCategories.schema";

export function createGetCategoriesRoutes(
  getCategoriesController: GetCategoriesController,
): Router {
  const router = Router();

  router.get(
    "/get/:id",
    validate({ params: getOneCategorySchema }),
    (req, res, next) => {
      void getCategoriesController.getOneCategory(req, res, next);
    },
  );

  return router;
}
