import { Router, type RequestHandler } from "express";
import { validate } from "../../../../cross-cutting/Validator/validator";
import type { GetShopFollowsController } from "../controllers/getShopFollows.controller";
import {
  getShopFollowersSchema,
  getUserFollowingSchema,
  isFollowingShopSchema,
} from "../request-schemas/getShopFollows.schema";

export function createGetShopFollowsRoutes(
  getShopFollowsController: GetShopFollowsController,
  authenticate: RequestHandler,
): Router {
  const router = Router();

  router.get(
    "/followers",
    authenticate,
    validate({ query: getShopFollowersSchema }),
    (req, res, next) => {
      void getShopFollowsController.getShopFollowers(req, res, next);
    },
  );

  router.get(
    "/following",
    authenticate,
    validate({ query: getUserFollowingSchema }),
    (req, res, next) => {
      void getShopFollowsController.getUserFollowing(req, res, next);
    },
  );

  router.get(
    "/is-following",
    authenticate,
    validate({ query: isFollowingShopSchema }),
    (req, res, next) => {
      void getShopFollowsController.isUserFollowing(req, res, next);
    },
  );

  return router;
}
