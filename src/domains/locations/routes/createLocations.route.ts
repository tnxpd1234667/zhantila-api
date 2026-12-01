import { Router } from "express";
import { validate } from "../../../cross-cutting/Validator/validator";
import type { CreateLocationsController } from "../controllers/createLocations.controller";
import { createLocationSchema } from "../request-schemas/createLocations.schema";

export function createCreateLocationsRoutes(
  createLocationsController: CreateLocationsController,
): Router {
  const router = Router();

  router.post(
    "/",
    validate({ body: createLocationSchema }),
    (req, res, next) => {
      void createLocationsController.createLocation(req, res, next);
    },
  );

  return router;
}
