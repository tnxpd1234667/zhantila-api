import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import {
  inlineApiErrorResponse,
  inlineSuccessResponse,
  sessionCookieSecurityRequirement,
} from "../../../../../Infrastructure/openapi/Document";
import { isFollowingShopSchema } from "../../request-schemas/getShopFollows.schema";

const isFollowingShopOpenApiQuerySchema = isFollowingShopSchema.extend({
  shop_id: isFollowingShopSchema.shape.shop_id.describe(
    "UUID of the shop whose follow status is requested.",
  ),
});

export function registerIsFollowingShopOpenAPI(
  registry: OpenAPIRegistry,
): void {
  registry.registerPath({
    method: "get",
    path: "/api/v1/shops/follows/is-following",
    operationId: "isFollowingShop",
    summary: "Check shop follow status",
    description:
      "Returns whether the authenticated user currently follows the supplied shop.",
    tags: ["Shop follows"],
    security: sessionCookieSecurityRequirement,
    request: {
      query: isFollowingShopOpenApiQuerySchema,
    },
    responses: {
      200: inlineSuccessResponse(
        "Follow status retrieved successfully.",
        "Follow status retrieved successfully.",
        z.boolean().describe("True when the authenticated user follows the shop."),
      ),
      400: inlineApiErrorResponse("The request query is invalid."),
      401: inlineApiErrorResponse("Authentication is required."),
      500: inlineApiErrorResponse("The follow status could not be retrieved."),
    },
  });
}
