import { Router } from "express";
import { validate } from "../../../cross-cutting/Validator/validator";
import type { UpdateUserController } from "../controllers/updateUsers.controller";
import {
  updateUserParamsSchema,
  updateUserRoleSchema,
  updateUserSchema,
} from "../request-schemas/updateUsers.schema";

export function createUpdateUsersRoutes(
  updateUserController: UpdateUserController,
): Router {
  const router = Router();

  router.patch(
    "/me",
    validate({ body: updateUserSchema }),
    (req, res, next) => {
      void updateUserController.updateUser(req, res, next);
    },
  );

  router.patch(
    "/:id/role",
    validate({
      params: updateUserParamsSchema,
      body: updateUserRoleSchema,
    }),
    (req, res, next) => {
      void updateUserController.updateUserRole(req, res, next);
    },
  );

  return router;
}
