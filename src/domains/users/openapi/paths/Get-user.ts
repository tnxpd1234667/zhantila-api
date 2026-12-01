import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import {
  inlineApiErrorResponse,
  inlineSuccessResponse,
  sessionCookieSecurityRequirement,
} from "../../../../Infrastructure/openapi/Document";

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

export function registerGetUserOpenAPI(registry: OpenAPIRegistry): void {
  registry.registerPath({
    method: "get",
    path: "/api/v1/users/me",
    operationId: "getCurrentUser",
    summary: "Get the authenticated user",
    description:
      "Returns the profile of the user associated with the authenticated session.",
    tags: ["Users"],
    security: sessionCookieSecurityRequirement,
    responses: {
      200: inlineSuccessResponse(
        "The authenticated user's profile.",
        "User retrieved successfully.",
        userSchema,
      ),
      401: inlineApiErrorResponse("Authentication is required."),
      403: inlineApiErrorResponse("The user is not permitted to read this profile."),
      404: inlineApiErrorResponse("The authenticated user was not found."),
      500: inlineApiErrorResponse("The user could not be retrieved."),
    },
  });
}
