import { Router } from "express";
import { validate } from "../../../cross-cutting/Validator/validator";
import type { DeleteUserController } from "../controllers/deleteUser.controller";
import { getOneUserSchema } from "../request-schemas/getUsers.schema";

export function createDeleteUserRoutes(
  deleteUserController: DeleteUserController,
): Router {
  const router = Router();

  router.delete("/me", (req, res, next) => {
    void deleteUserController.deleteSelf(req, res, next);
  });

  router.delete(
    "/:id",
    validate({
      params: getOneUserSchema.pick({ id: true }),
    }),
    (req, res, next) => {
      void deleteUserController.deleteUser(req, res, next);
    },
  );

  return router;
}
