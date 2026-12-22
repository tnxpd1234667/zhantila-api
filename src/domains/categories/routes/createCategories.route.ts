import { Router, type RequestHandler } from "express";
import { validate } from "../../../cross-cutting/Validator/validator";
import type { CreateCategoriesController } from "../controllers/createCategories.controller";
import { createCategorySchema } from "../request-schemas/createCategories.schema";

export function createCreateCategoriesRoutes(
  createCategoriesController: CreateCategoriesController,
  authenticate: RequestHandler,
): Router {
  const router = Router();

  router.post(
    "/create",
    authenticate,
    validate({ body: createCategorySchema }),
    (req, res, next) => {
      void createCategoriesController.createCategory(req, res, next);
    },
  );

  return router;
}
