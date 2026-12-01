import { Router } from "express";
import { validate } from "../../../cross-cutting/Validator/validator";
import type { GetLocationsController } from "../controllers/getLocations.controller";
import {
  getAllLocationsSchema,
  getOneLocationSchema,
} from "../request-schemas/getLocations.schema";

export function createGetLocationsRoutes(
  getLocationsController: GetLocationsController,
): Router {
  const router = Router();

  router.get(
    "/",
    validate({ query: getAllLocationsSchema }),
    (req, res, next) => {
      void getLocationsController.getAllLocations(req, res, next);
    },
  );

  router.get(
    "/:location_id",
    validate({ params: getOneLocationSchema }),
    (req, res, next) => {
      void getLocationsController.getOneLocation(req, res, next);
    },
  );

  return router;
}
