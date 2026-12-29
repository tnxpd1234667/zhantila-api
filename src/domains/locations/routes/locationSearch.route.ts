import { Router } from "express";
import { validate } from "../../../cross-cutting/Validator/validator";
import type { LocationSearchController } from "../controllers/locationSearch.controller";
import {
  lookupLocationQuerySchema,
  searchLocationsQuerySchema,
} from "../request-schemas/locationProvider.schema";

export function createLocationSearchRoutes(
  controller: LocationSearchController,
): Router {
  const router = Router();

  router.get(
    "/search",
    validate({ query: searchLocationsQuerySchema }),
    (req, res, next) => {
      void controller.search(req, res, next);
    },
  );

  router.get(
    "/lookup",
    validate({ query: lookupLocationQuerySchema }),
    (req, res, next) => {
      void controller.lookup(req, res, next);
    },
  );

  return router;
}
