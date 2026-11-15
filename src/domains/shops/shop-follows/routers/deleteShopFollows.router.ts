import { Router, type RequestHandler } from "express";
import { validate } from "../../../../cross-cutting/Validator/validator";
import type { DeleteShopFollowsController } from "../controllers/deleteShopFollows.controller";
import { deleteShopFollowSchema } from "../request-schemas/deleteShopFollows.schema";

export function createDeleteShopFollowsRoutes(
  deleteShopFollowsController: DeleteShopFollowsController,
  authenticate: RequestHandler,
): Router {
  const router = Router();

  router.delete(
    "/:shop_id",
    authenticate,
    validate({ params: deleteShopFollowSchema }),
    (req, res, next) => {
      void deleteShopFollowsController.removeShopFollow(req, res, next);
    },
  );

  return router;
}
