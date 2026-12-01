import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import {
  inlineApiErrorResponse,
  inlineSuccessResponse,
  sessionCookieSecurityRequirement,
} from "../../../../Infrastructure/openapi/Document";
import {
  updateUserParamsSchema,
  updateUserRoleSchema,
} from "../../request-schemas/updateUsers.schema";

const paramsSchema = updateUserParamsSchema.extend({
  id: updateUserParamsSchema.shape.id.describe(
    "UUID of the user whose platform role will be changed.",
  ),
});

const bodySchema = updateUserRoleSchema.extend({
  oldRoleName: updateUserRoleSchema.shape.oldRoleName.describe(
    "Current platform role name assigned to the user.",
  ),
  newRoleName: updateUserRoleSchema.shape.newRoleName.describe(
    "New platform role name to assign to the user.",
  ),
});

const updatedRoleSchema = z.object({
  user_role_id: z.uuid(),
  role_id: z.uuid(),
});

export function registerUpdateUserRoleOpenAPI(registry: OpenAPIRegistry): void {
  registry.registerPath({
    method: "patch",
    path: "/api/v1/users/{id}/role",
    operationId: "updateUserRole",
    summary: "Change a user's platform role",
    description:
      "Changes the target user's platform role according to the role hierarchy.",
    tags: ["Users"],
    security: sessionCookieSecurityRequirement,
    request: {
      params: paramsSchema,
      body: {
        required: true,
        content: {
          "application/json": {
            schema: bodySchema,
          },
        },
      },
    },
    responses: {
      200: inlineSuccessResponse(
        "The user's platform role was updated.",
        "User role updated successfully.",
        updatedRoleSchema,
      ),
      400: inlineApiErrorResponse("The user id or request body is invalid."),
      401: inlineApiErrorResponse("Authentication is required."),
      403: inlineApiErrorResponse("The user is not permitted to change this role."),
      404: inlineApiErrorResponse("The user, role, or role assignment was not found."),
      500: inlineApiErrorResponse("The user role could not be updated."),
    },
  });
}
