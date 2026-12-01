import { Router, type RequestHandler } from "express";
import { validate } from "../../../cross-cutting/Validator/validator";
import type { CreateLocationRequestsController } from "../controllers/createLocationRequests.controller";
import { createLocationRequestSchema } from "../request-schemas/createLocationRequests.schema";

export function createCreateLocationRequestsRoutes(
  createLocationRequestsController: CreateLocationRequestsController,
  authenticate: RequestHandler,
): Router {
  const router = Router();

  router.post(
    "/",
    authenticate,
    validate({ body: createLocationRequestSchema }),
    (req, res, next) => {
      void createLocationRequestsController.createLocationRequest(
        req,
        res,
        next,
      );
    },
  );

  return router;
}
