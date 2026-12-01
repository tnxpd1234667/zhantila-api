import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import {
  inlineApiErrorResponse,
  inlineSuccessResponse,
  sessionCookieSecurityRequirement,
} from "../../../../Infrastructure/openapi/Document";
import { getOneUserSchema } from "../../request-schemas/getUsers.schema";

const paramsSchema = getOneUserSchema.pick({ id: true }).extend({
  id: getOneUserSchema.shape.id.describe("UUID of the user to delete."),
});

const deletedUserSchema = z.object({
  deleted: z.literal(true),
});

export function registerDeleteOneUserOpenAPI(registry: OpenAPIRegistry): void {
  registry.registerPath({
    method: "delete",
    path: "/api/v1/users/{id}",
    operationId: "deleteUserById",
    summary: "Delete one user",
    description: "Soft-deletes the specified user account.",
    tags: ["Users"],
    security: sessionCookieSecurityRequirement,
    request: {
      params: paramsSchema,
    },
    responses: {
      200: inlineSuccessResponse(
        "The account was deleted.",
        "User deleted successfully.",
        deletedUserSchema,
      ),
      400: inlineApiErrorResponse("The user id is invalid."),
      401: inlineApiErrorResponse("Authentication is required."),
      403: inlineApiErrorResponse("The user is not permitted to delete this account."),
      404: inlineApiErrorResponse("The requested user was not found."),
      500: inlineApiErrorResponse("The user could not be deleted."),
    },
  });
}
