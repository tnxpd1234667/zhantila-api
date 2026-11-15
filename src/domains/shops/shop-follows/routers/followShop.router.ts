import { Router, type RequestHandler } from "express";
import { validate } from "../../../../cross-cutting/Validator/validator";
import type { FollowShopsController } from "../controllers/followShops.controller";
import { followShopSchema } from "../request-schemas/followShops.schema";

export function createFollowShopRoutes(
  followShopsController: FollowShopsController,
  authenticate: RequestHandler,
): Router {
  const router = Router();

  router.post(
    "/",
    authenticate,
    validate({ body: followShopSchema }),
    (req, res, next) => {
      void followShopsController.followShop(req, res, next);
    },
  );

  return router;
}
