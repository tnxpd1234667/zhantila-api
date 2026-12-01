import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import {
  inlineApiErrorResponse,
  inlineSuccessResponse,
  sessionCookieSecurityRequirement,
} from "../../../../../Infrastructure/openapi/Document";
import { followShopSchema } from "../../request-schemas/followShops.schema";

const followShopOpenApiBodySchema = followShopSchema.extend({
  shop_id: followShopSchema.shape.shop_id.describe("UUID of the shop to follow."),
});

const followShopResponseDataSchema = z.object({
  id: z.uuid().describe("Shop follow UUID."),
  user_id: z.uuid().describe("UUID of the authenticated user."),
  shop_id: z.uuid().describe("UUID of the followed shop."),
  followed_at: z.date().describe("Follow creation timestamp."),
});

export function registerFollowShopOpenAPI(registry: OpenAPIRegistry): void {
  registry.registerPath({
    method: "post",
    path: "/api/v1/shops/follows",
    operationId: "followShop",
    summary: "Follow a shop",
    description: "Creates a shop follow for the authenticated user.",
    tags: ["Shop follows"],
    security: sessionCookieSecurityRequirement,
    request: {
      body: {
        required: true,
        content: {
          "application/json": {
            schema: followShopOpenApiBodySchema,
          },
        },
      },
    },
    responses: {
      201: inlineSuccessResponse(
        "Shop followed successfully.",
        "Shop followed successfully.",
        followShopResponseDataSchema,
      ),
      400: inlineApiErrorResponse("The request body is invalid."),
      401: inlineApiErrorResponse("Authentication is required."),
      409: inlineApiErrorResponse("The authenticated user already follows this shop."),
      500: inlineApiErrorResponse("The shop could not be followed."),
    },
  });
}
