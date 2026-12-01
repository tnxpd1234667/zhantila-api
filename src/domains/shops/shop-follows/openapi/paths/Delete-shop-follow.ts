import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import {
  inlineApiErrorResponse,
  inlineSuccessResponse,
  sessionCookieSecurityRequirement,
} from "../../../../../Infrastructure/openapi/Document";
import { deleteShopFollowSchema } from "../../request-schemas/deleteShopFollows.schema";

const deleteShopFollowOpenApiParamsSchema = deleteShopFollowSchema.extend({
  shop_id: deleteShopFollowSchema.shape.shop_id.describe(
    "UUID of the shop to unfollow.",
  ),
});

export function registerDeleteShopFollowOpenAPI(
  registry: OpenAPIRegistry,
): void {
  registry.registerPath({
    method: "delete",
    path: "/api/v1/shops/follows/{shop_id}",
    operationId: "deleteShopFollow",
    summary: "Unfollow a shop",
    description: "Removes the authenticated user's follow of the supplied shop.",
    tags: ["Shop follows"],
    security: sessionCookieSecurityRequirement,
    request: {
      params: deleteShopFollowOpenApiParamsSchema,
    },
    responses: {
      200: inlineSuccessResponse(
        "Shop unfollowed successfully.",
        "Shop unfollowed successfully.",
        z.boolean().describe("Whether the shop follow was removed."),
      ),
      400: inlineApiErrorResponse("The shop id is invalid."),
      401: inlineApiErrorResponse("Authentication is required."),
      403: inlineApiErrorResponse("The user is not allowed to unfollow this shop."),
      500: inlineApiErrorResponse("The shop follow could not be removed."),
    },
  });
}
