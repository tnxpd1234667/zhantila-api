import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import {
  inlineApiErrorResponse,
  inlineSuccessResponse,
  sessionCookieSecurityRequirement,
} from "../../../../Infrastructure/openapi/Document";
import { getOneShopSchema } from "../../request-schemas/getShops.schema";

const getOneShopOpenApiParamsSchema = getOneShopSchema
  .pick({ id: true })
  .extend({
    id: getOneShopSchema.shape.id.describe("UUID of the shop to retrieve."),
  });

const getOneShopOpenApiQuerySchema = getOneShopSchema
  .pick({ getDeletedShops: true })
  .extend({
    getDeletedShops: getOneShopSchema.shape.getDeletedShops.describe(
      "Include soft-deleted shops when true. Defaults to false.",
    ),
  });

const getOneShopResponseDataSchema = z.object({
  id: z.uuid().describe("Shop UUID."),
  display_name: z.string().describe("Shop display name."),
  description: z.string().optional().describe("Optional shop description."),
  status: z
    .enum(["unverified", "verified", "partner"])
    .describe("Shop verification status."),
  is_closed: z.boolean().describe("Whether the shop is closed."),
  owner_id: z.uuid().describe("UUID of the shop owner."),
  created_at: z.date().describe("Shop creation timestamp."),
  updated_at: z.date().describe("Shop last-update timestamp."),
});

export function registerGetOneShopOpenAPI(registry: OpenAPIRegistry): void {
  registry.registerPath({
    method: "get",
    path: "/api/v1/shops/{id}",
    operationId: "getOneShop",
    summary: "Get one shop",
    description: "Returns a shop visible to the authenticated user.",
    tags: ["Shops"],
    security: sessionCookieSecurityRequirement,
    request: {
      params: getOneShopOpenApiParamsSchema,
      query: getOneShopOpenApiQuerySchema,
    },
    responses: {
      200: inlineSuccessResponse(
        "Shop retrieved successfully.",
        "Shop retrieved successfully.",
        getOneShopResponseDataSchema,
      ),
      400: inlineApiErrorResponse("The shop id or query is invalid."),
      401: inlineApiErrorResponse("Authentication is required."),
      403: inlineApiErrorResponse("The user is not allowed to read this shop."),
      404: inlineApiErrorResponse("The shop was not found."),
      500: inlineApiErrorResponse("The shop could not be retrieved."),
    },
  });
}
