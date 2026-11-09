import { Router } from "express";
import { validate } from "../../../cross-cutting/Validator/validator";
import type { GetUsersController } from "../controllers/getUsers.controller";
import {
  getAllUsersSchema,
  getOneUserSchema,
} from "../request-schemas/getUsers.schema";

export function createGetUsersRoutes(
  getUsersController: GetUsersController,
): Router {
  const router = Router();

  router.get("/me", (req, res, next) => {
    void getUsersController.getSelf(req, res, next);
  });

  router.get(
    "/:id",
    validate({
      params: getOneUserSchema,
      query: getOneUserSchema.pick({ getDeletedUsers: true }),
    }),
    (req, res, next) => {
      void getUsersController.getOneUser(req, res, next);
    },
  );

  router.get(
    "/",
    validate({ query: getAllUsersSchema }),
    (req, res, next) => {
      void getUsersController.getAllUsers(req, res, next);
    },
  );

  return router;
}
