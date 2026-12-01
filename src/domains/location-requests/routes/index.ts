import { Router, type RequestHandler } from "express";
import type { CreateLocationRequestsController } from "../controllers/createLocationRequests.controller";
import type { DeleteLocationRequestsController } from "../controllers/deleteLocationRequests.controller";
import type { GetLocationRequestsController } from "../controllers/getLocationRequests.controller";
import type { UpdateLocationRequestsController } from "../controllers/updateLocationRequests.controller";
import { createCreateLocationRequestsRoutes } from "./createLocationRequests.route";
import { createDeleteLocationRequestsRoutes } from "./deleteLocationRequests.route";
import { createGetLocationRequestsRoutes } from "./getLocationRequests.route";
import { createUpdateLocationRequestsRoutes } from "./updateLocationRequests.route";

export function createLocationRequestsRoutes(
  createLocationRequestsController: CreateLocationRequestsController,
  getLocationRequestsController: GetLocationRequestsController,
  updateLocationRequestsController: UpdateLocationRequestsController,
  deleteLocationRequestsController: DeleteLocationRequestsController,
  authenticate: RequestHandler,
): Router {
  const router = Router();

  router.use(
    createCreateLocationRequestsRoutes(
      createLocationRequestsController,
      authenticate,
    ),
  );
  router.use(
    createGetLocationRequestsRoutes(getLocationRequestsController, authenticate),
  );
  router.use(
    createUpdateLocationRequestsRoutes(
      updateLocationRequestsController,
      authenticate,
    ),
  );
  router.use(
    createDeleteLocationRequestsRoutes(
      deleteLocationRequestsController,
      authenticate,
    ),
  );

  return router;
}
