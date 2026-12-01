import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import {
  inlineApiErrorResponse,
  inlineSuccessResponse,
  sessionCookieSecurityRequirement,
} from "../../../../Infrastructure/openapi/Document";
import { getOneUserSchema } from "../../request-schemas/getUsers.schema";

const paramsSchema = getOneUserSchema.pick({ id: true }).extend({
  id: getOneUserSchema.shape.id.describe("UUID of the user to retrieve."),
});

const querySchema = getOneUserSchema.pick({ getDeletedUsers: true }).extend({
  getDeletedUsers: getOneUserSchema.shape.getDeletedUsers.describe(
    "Include soft-deleted users when true. Defaults to false.",
  ),
});

const userSchema = z.object({
  id: z.uuid(),
  keycloak_subject: z.string(),
  email: z.email(),
  display_name: z.string(),
  ref_code: z.string().nullable().optional(),
  location_id: z.uuid(),
  userRoleIds: z.array(z.uuid()),
  created_at: z.date(),
  updated_at: z.date(),
});

export function registerGetOneUserOpenAPI(registry: OpenAPIRegistry): void {
  registry.registerPath({
    method: "get",
    path: "/api/v1/users/{id}",
    operationId: "getUserById",
    summary: "Get one user",
    description: "Returns a user by id for an authenticated requester.",
    tags: ["Users"],
    security: sessionCookieSecurityRequirement,
    request: {
      params: paramsSchema,
      query: querySchema,
    },
    responses: {
      200: inlineSuccessResponse(
        "The requested user's profile.",
        "User retrieved successfully.",
        userSchema,
      ),
      400: inlineApiErrorResponse("The user id is invalid."),
      401: inlineApiErrorResponse("Authentication is required."),
      403: inlineApiErrorResponse("The user is not permitted to read this profile."),
      404: inlineApiErrorResponse("The requested user was not found."),
      500: inlineApiErrorResponse("The user could not be retrieved."),
    },
  });
}
