import { Router, type RequestHandler } from "express";
import { validate } from "../../../cross-cutting/Validator/validator";
import type { DeleteLocationsController } from "../controllers/deleteLocations.controller";
import { getOneLocationSchema } from "../request-schemas/getLocations.schema";

export function createDeleteLocationsRoutes(
  deleteLocationsController: DeleteLocationsController,
  authenticate: RequestHandler,
): Router {
  const router = Router();

  router.delete(
    "/:location_id",
    authenticate,
    validate({
      params: getOneLocationSchema,
    }),
    (req, res, next) => {
      void deleteLocationsController.deleteLocation(req, res, next);
    },
  );

  return router;
}
