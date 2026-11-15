import { Router, type RequestHandler } from "express";
import { validate } from "../../../cross-cutting/Validator/validator";
import type { DeleteShopsController } from "../controllers/deleteShops.controller";
import { getOneShopSchema } from "../request-schemas/getShops.schema";

export function createDeleteShopsRoutes(
  deleteShopsController: DeleteShopsController,
  authenticate: RequestHandler,
): Router {
  const router = Router();

  router.delete(
    "/:id",
    authenticate,
    validate({
      params: getOneShopSchema.pick({ id: true }),
    }),
    (req, res, next) => {
      void deleteShopsController.deleteShop(req, res, next);
    },
  );

  return router;
}
