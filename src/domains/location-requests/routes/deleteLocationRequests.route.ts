import { Router, type RequestHandler } from "express";
import { validate } from "../../../cross-cutting/Validator/validator";
import type { DeleteLocationRequestsController } from "../controllers/deleteLocationRequests.controller";
import { getOneLocationRequestSchema } from "../request-schemas/getLocationRequests.schema";

export function createDeleteLocationRequestsRoutes(
  deleteLocationRequestsController: DeleteLocationRequestsController,
  authenticate: RequestHandler,
): Router {
  const router = Router();

  router.delete(
    "/:location_request_id",
    authenticate,
    validate({ params: getOneLocationRequestSchema }),
    (req, res, next) => {
      void deleteLocationRequestsController.deleteLocationRequest(
        req,
        res,
        next,
      );
    },
  );

  return router;
}
