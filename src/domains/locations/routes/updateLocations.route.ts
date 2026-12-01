import { Router, type RequestHandler } from "express";
import { validate } from "../../../cross-cutting/Validator/validator";
import type { UpdateLocationsController } from "../controllers/updateLocations.controller";
import { getOneLocationSchema } from "../request-schemas/getLocations.schema";
import { updateLocationSchema } from "../request-schemas/updateLocations.schema";

export function createUpdateLocationsRoutes(
  updateLocationsController: UpdateLocationsController,
  authenticate: RequestHandler,
): Router {
  const router = Router();

  router.put(
    "/:location_id",
    authenticate,
    validate({
      params: getOneLocationSchema,
      body: updateLocationSchema,
    }),
    (req, res, next) => {
      void updateLocationsController.updateLocation(req, res, next);
    },
  );

  return router;
}
