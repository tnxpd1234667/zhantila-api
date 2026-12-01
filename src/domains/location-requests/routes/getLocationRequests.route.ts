import { Router, type RequestHandler } from "express";
import { validate } from "../../../cross-cutting/Validator/validator";
import type { GetLocationRequestsController } from "../controllers/getLocationRequests.controller";
import {
  getAllLocationRequestsSchema,
  getOneLocationRequestSchema,
} from "../request-schemas/getLocationRequests.schema";

export function createGetLocationRequestsRoutes(
  getLocationRequestsController: GetLocationRequestsController,
  authenticate: RequestHandler,
): Router {
  const router = Router();

  router.get(
    "/",
    authenticate,
    validate({ query: getAllLocationRequestsSchema }),
    (req, res, next) => {
      void getLocationRequestsController.getAllLocationRequests(
        req,
        res,
        next,
      );
    },
  );

  router.get(
    "/:location_request_id",
    authenticate,
    validate({ params: getOneLocationRequestSchema }),
    (req, res, next) => {
      void getLocationRequestsController.getOneLocationRequest(
        req,
        res,
        next,
      );
    },
  );

  return router;
}
