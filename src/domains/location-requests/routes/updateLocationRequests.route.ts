import { Router, type RequestHandler } from "express";
import { validate } from "../../../cross-cutting/Validator/validator";
import type { UpdateLocationRequestsController } from "../controllers/updateLocationRequests.controller";
import { getOneLocationRequestSchema } from "../request-schemas/getLocationRequests.schema";
import { updateLocationRequestSchema } from "../request-schemas/updateLocationRequests.schema";

export function createUpdateLocationRequestsRoutes(
  updateLocationRequestsController: UpdateLocationRequestsController,
  authenticate: RequestHandler,
): Router {
  const router = Router();

  router.patch(
    "/:location_request_id",
    authenticate,
    validate({
      params: getOneLocationRequestSchema,
      body: updateLocationRequestSchema,
    }),
    (req, res, next) => {
      void updateLocationRequestsController.updateLocationRequest(
        req,
        res,
        next,
      );
    },
  );

  return router;
}
