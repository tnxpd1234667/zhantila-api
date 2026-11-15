import { Router, type RequestHandler } from "express";
import { validate } from "../../../cross-cutting/Validator/validator";
import type { UpdateShopsController } from "../controllers/updateShop.controller";
import { getOneShopSchema } from "../request-schemas/getShops.schema";
import { updateShopSchema } from "../request-schemas/updateShops.schema";

export function createUpdateShopsRoutes(
  updateShopsController: UpdateShopsController,
  authenticate: RequestHandler,
): Router {
  const router = Router();

  router.patch(
    "/:id",
    authenticate,
    validate({
      params: getOneShopSchema.pick({ id: true }),
      body: updateShopSchema,
    }),
    (req, res, next) => {
      void updateShopsController.updateShop(req, res, next);
    },
  );

  return router;
}
