import { Router, type RequestHandler } from "express";
import { validate } from "../../../cross-cutting/Validator/validator";
import type { GetShopsController } from "../controllers/getShops.controller";
import {
  getAllShopsSchema,
  getOneShopSchema,
} from "../request-schemas/getShops.schema";

export function createGetShopsRoutes(
  getShopsController: GetShopsController,
  authenticate: RequestHandler,
): Router {
  const router = Router();

  router.get(
    "/",
    validate({ query: getAllShopsSchema }),
    (req, res, next) => {
      void getShopsController.getAllShops(req, res, next);
    },
  );

  router.get(
    "/:id",
    authenticate,
    validate({
      params: getOneShopSchema.pick({ id: true }),
      query: getOneShopSchema.pick({ getDeletedShops: true }),
    }),
    (req, res, next) => {
      void getShopsController.getOneShop(req, res, next);
    },
  );

  return router;
}
