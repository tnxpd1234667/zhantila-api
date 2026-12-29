import { Router, type RequestHandler } from "express";
import { validate } from "../../../cross-cutting/Validator/validator";
import type { RecommendationsController } from "../controllers/recommendations.controller";
import { getRecommendationsQuerySchema } from "../request-schemas/recommendations.schema";

export function createRecommendationsRoutes(
  controller: RecommendationsController,
  authenticate: RequestHandler,
): Router {
  const router = Router();

  const optionalAuthenticate: RequestHandler = (req, res, next) => {
    const sessionId = req.cookies?.zhantila_session;
    if (!sessionId) {
      next();
      return;
    }
    void authenticate(req, res, next);
  };

  router.get("/status", (req, res, next) => {
    void controller.getStatus(req, res, next);
  });

  router.get(
    "/",
    optionalAuthenticate,
    validate({ query: getRecommendationsQuerySchema }),
    (req, res, next) => {
      void controller.getRecommendations(req, res, next);
    },
  );

  return router;
}
