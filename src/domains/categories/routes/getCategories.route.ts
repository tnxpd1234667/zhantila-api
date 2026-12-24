import { Router, type RequestHandler } from "express";
import { validate } from "../../../cross-cutting/Validator/validator";
import type { GetCategoriesController } from "../controllers/getCategories.controller";
import {
  getAllCategoriesSchema,
  getOneCategorySchema,
} from "../request-schemas/getCategories.schema";

export function createGetCategoriesRoutes(
  getCategoriesController: GetCategoriesController,
  authenticate?: RequestHandler,
): Router {
  const router = Router();
  const optionalAuthenticate: RequestHandler = (req, res, next) => {
    if (!authenticate) {
      next();
      return;
    }

    const sessionId = req.cookies?.zhantila_session;
    if (!sessionId) {
      next();
      return;
    }

    void authenticate(req, res, next);
  };

  router.get(
    "/get/:id",
    validate({ params: getOneCategorySchema }),
    (req, res, next) => {
      void getCategoriesController.getOneCategory(req, res, next);
    },
  );

  router.get(
    "/get",
    optionalAuthenticate,
    validate({ query: getAllCategoriesSchema }),
    (req, res, next) => {
      void getCategoriesController.getAllCategories(req, res, next);
    },
  );

  return router;
}
