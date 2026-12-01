import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import {
  inlineApiErrorResponse,
  inlineSuccessResponse,
  sessionCookieSecurityRequirement,
} from "../../../../../Infrastructure/openapi/Document";
import { getUserFollowingSchema } from "../../request-schemas/getShopFollows.schema";

const getUserFollowingOpenApiQuerySchema = getUserFollowingSchema.extend({
  limit: getUserFollowingSchema.shape.limit.describe(
    "Required maximum number of followed shops returned per page, from 1 to 100.",
  ),
  page: getUserFollowingSchema.shape.page.describe(
    "Required 1-based page number.",
  ),
  order: getUserFollowingSchema.shape.order.describe(
    "Follow creation-date sort direction. Defaults to desc.",
  ),
});

const userFollowingResponseDataSchema = z.object({
  data: z.array(
    z.object({
      id: z.uuid().describe("Shop follow UUID."),
      shop: z.object({
        id: z.uuid().describe("Shop UUID."),
        display_name: z.string().describe("Shop display name."),
      }),
      followed_at: z.date().describe("Follow creation timestamp."),
    }),
  ),
  meta: z.object({
    page: z.number().int().describe("Current page number."),
    limit: z.number().int().describe("Page size."),
    total: z.number().int().describe("Total number of followed shops."),
  }),
});

export function registerGetUserFollowingOpenAPI(
  registry: OpenAPIRegistry,
): void {
  registry.registerPath({
    method: "get",
    path: "/api/v1/shops/follows/following",
    operationId: "getUserFollowing",
    summary: "Get followed shops",
    description: "Returns paginated shops followed by the authenticated user.",
    tags: ["Shop follows"],
    security: sessionCookieSecurityRequirement,
    request: {
      query: getUserFollowingOpenApiQuerySchema,
    },
    responses: {
      200: inlineSuccessResponse(
        "Followed shops retrieved successfully.",
        "Followed shops retrieved successfully.",
        userFollowingResponseDataSchema,
      ),
      400: inlineApiErrorResponse("The request query is invalid."),
      401: inlineApiErrorResponse("Authentication is required."),
      500: inlineApiErrorResponse("The followed shops could not be retrieved."),
    },
  });
}
