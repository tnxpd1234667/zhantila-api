import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import {
  inlineApiErrorResponse,
  inlineSuccessResponse,
  sessionCookieSecurityRequirement,
} from "../../../../../Infrastructure/openapi/Document";
import { getShopFollowersSchema } from "../../request-schemas/getShopFollows.schema";

const getShopFollowersOpenApiQuerySchema = getShopFollowersSchema.extend({
  limit: getShopFollowersSchema.shape.limit.describe(
    "Required maximum number of followers returned per page, from 1 to 100.",
  ),
  page: getShopFollowersSchema.shape.page.describe(
    "Required 1-based page number.",
  ),
  order: getShopFollowersSchema.shape.order.describe(
    "Follow creation-date sort direction. Defaults to desc.",
  ),
  shop_id: getShopFollowersSchema.shape.shop_id.describe(
    "UUID of the shop whose followers are requested.",
  ),
});

const shopFollowersResponseDataSchema = z.object({
  data: z.array(
    z.object({
      id: z.uuid().describe("Shop follow UUID."),
      user: z.object({
        id: z.uuid().describe("User UUID."),
        display_name: z.string().describe("User display name."),
      }),
      followed_at: z.date().describe("Follow creation timestamp."),
    }),
  ),
  meta: z.object({
    page: z.number().int().describe("Current page number."),
    limit: z.number().int().describe("Page size."),
    total: z.number().int().describe("Total number of followers."),
  }),
});

export function registerGetShopFollowersOpenAPI(
  registry: OpenAPIRegistry,
): void {
  registry.registerPath({
    method: "get",
    path: "/api/v1/shops/follows/followers",
    operationId: "getShopFollowers",
    summary: "Get shop followers",
    description:
      "Returns paginated followers for a shop owned by the authenticated user.",
    tags: ["Shop follows"],
    security: sessionCookieSecurityRequirement,
    request: {
      query: getShopFollowersOpenApiQuerySchema,
    },
    responses: {
      200: inlineSuccessResponse(
        "Shop followers retrieved successfully.",
        "Shop followers retrieved successfully.",
        shopFollowersResponseDataSchema,
      ),
      400: inlineApiErrorResponse("The request query is invalid."),
      401: inlineApiErrorResponse("Authentication is required."),
      403: inlineApiErrorResponse("The user is not allowed to view these followers."),
      404: inlineApiErrorResponse("The shop was not found."),
      500: inlineApiErrorResponse("The shop followers could not be retrieved."),
    },
  });
}
