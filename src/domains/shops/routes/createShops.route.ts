import { Router } from "express";
import { validate } from "../../../cross-cutting/Validator/validator";
import type { CreateShopsController } from "../controllers/createShops.controller";
import { createShopSchema } from "../request-schemas/createShop.schema";

export function createShopsRoutes(
  createShopsController: CreateShopsController,
): Router {
  const router = Router();

  router.post(
    "/",
    validate({ body: createShopSchema }),
    (req, res, next) => {
      void createShopsController.createShop(req, res, next);
    },
  );

  return router;
}
