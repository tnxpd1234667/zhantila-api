import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import {
  inlineApiErrorResponse,
  inlineSuccessResponse,
  sessionCookieSecurityRequirement,
} from "../../../../Infrastructure/openapi/Document";
import { updateUserSchema } from "../../request-schemas/updateUsers.schema";

const displayNameSchema = updateUserSchema.shape.display_name
  .unwrap()
  .describe("New display name. At least one field must be provided.");

const locationIdSchema = updateUserSchema.shape.location_id
  .unwrap()
  .describe("New location UUID. At least one field must be provided.");

const requestBodySchema = z.union([
  z.object({
    display_name: displayNameSchema,
    location_id: locationIdSchema.optional(),
  }),
  z.object({
    display_name: displayNameSchema.optional(),
    location_id: locationIdSchema,
  }),
]);

const updatedUserSchema = z.object({
  id: z.uuid(),
  display_name: z.string(),
  location_id: z.uuid(),
  updated_at: z.date(),
});

export function registerUpdateUserOpenAPI(registry: OpenAPIRegistry): void {
  registry.registerPath({
    method: "patch",
    path: "/api/v1/users/me",
    operationId: "updateCurrentUser",
    summary: "Update the authenticated user",
    description:
      "Updates the display name and/or location of the authenticated user.",
    tags: ["Users"],
    security: sessionCookieSecurityRequirement,
    request: {
      body: {
        required: true,
        content: {
          "application/json": {
            schema: requestBodySchema,
          },
        },
      },
    },
    responses: {
      200: inlineSuccessResponse(
        "The updated user profile.",
        "User updated successfully.",
        updatedUserSchema,
      ),
      400: inlineApiErrorResponse("The request body is invalid."),
      401: inlineApiErrorResponse("Authentication is required."),
      403: inlineApiErrorResponse("The user is not permitted to update this profile."),
      404: inlineApiErrorResponse("The authenticated user was not found."),
      500: inlineApiErrorResponse("The user could not be updated."),
    },
  });
}
