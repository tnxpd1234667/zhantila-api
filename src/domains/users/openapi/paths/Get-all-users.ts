import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import {
  inlineApiErrorResponse,
  inlineSuccessResponse,
  sessionCookieSecurityRequirement,
} from "../../../../Infrastructure/openapi/Document";
import { getAllUsersSchema } from "../../request-schemas/getUsers.schema";

const querySchema = getAllUsersSchema.extend({
  page: getAllUsersSchema.shape.page.describe(
    "1-based page number. Defaults to 1.",
  ),
  limit: getAllUsersSchema.shape.limit.describe(
    "Maximum number of users returned per page, from 1 to 100. Defaults to 10.",
  ),
  search: getAllUsersSchema.shape.search.describe(
    "Optional text matched against display name and email. Maximum 100 characters after trimming.",
  ),
  order: getAllUsersSchema.shape.order.describe(
    "Creation-date sort direction. Defaults to desc.",
  ),
  location_id: getAllUsersSchema.shape.location_id.describe(
    "Optional UUID used to return only users assigned to this location.",
  ),
  getDeletedUsers: getAllUsersSchema.shape.getDeletedUsers.describe(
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

const usersDataSchema = z.object({
  data: z.array(userSchema),
  meta: z.object({
    page: z.number().int(),
    limit: z.number().int(),
    total: z.number().int(),
  }),
});

export function registerGetAllUsersOpenAPI(registry: OpenAPIRegistry): void {
  registry.registerPath({
    method: "get",
    path: "/api/v1/users",
    operationId: "getAllUsers",
    summary: "Search users",
    description: "Returns a paginated, filtered list of users.",
    tags: ["Users"],
    security: sessionCookieSecurityRequirement,
    request: {
      query: querySchema,
    },
    responses: {
      200: inlineSuccessResponse(
        "Users retrieved successfully.",
        "Users retrieved successfully.",
        usersDataSchema,
      ),
      400: inlineApiErrorResponse("The query parameters are invalid."),
      401: inlineApiErrorResponse("Authentication is required."),
      403: inlineApiErrorResponse("The user is not permitted to list users."),
      500: inlineApiErrorResponse("Users could not be retrieved."),
    },
  });
}
