import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import {
  inlineApiErrorResponse,
  inlineSuccessResponse,
  sessionCookieSecurityRequirement,
} from "../../../../Infrastructure/openapi/Document";

const deletedUserSchema = z.object({
  deleted: z.literal(true),
});

export function registerDeleteUserOpenAPI(registry: OpenAPIRegistry): void {
  registry.registerPath({
    method: "delete",
    path: "/api/v1/users/me",
    operationId: "deleteCurrentUser",
    summary: "Delete the authenticated user",
    description: "Soft-deletes the authenticated user's account.",
    tags: ["Users"],
    security: sessionCookieSecurityRequirement,
    responses: {
      200: inlineSuccessResponse(
        "The account was deleted.",
        "User deleted successfully.",
        deletedUserSchema,
      ),
      401: inlineApiErrorResponse("Authentication is required."),
      403: inlineApiErrorResponse("The user is not permitted to delete this account."),
      404: inlineApiErrorResponse("The authenticated user was not found."),
      500: inlineApiErrorResponse("The user could not be deleted."),
    },
  });
}
