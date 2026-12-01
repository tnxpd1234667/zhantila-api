import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import {
  inlineApiErrorResponse,
  inlineAtLeastOneFieldSchema,
  inlineSuccessResponse,
  sessionCookieSecurityRequirement,
} from "../../../../Infrastructure/openapi/Document";
import { getOneShopSchema } from "../../request-schemas/getShops.schema";
import { updateShopSchema } from "../../request-schemas/updateShops.schema";

const updateShopOpenApiParamsSchema = getOneShopSchema
  .pick({ id: true })
  .extend({
    id: getOneShopSchema.shape.id.describe("UUID of the shop to update."),
  });

const updateShopOpenApiBodySchema = inlineAtLeastOneFieldSchema(
  updateShopSchema.shape,
).describe(
  "At least one of display_name, description, status, or is_closed must be provided.",
);

const updateShopResponseDataSchema = z.object({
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

export function registerUpdateShopOpenAPI(registry: OpenAPIRegistry): void {
  registry.registerPath({
    method: "patch",
    path: "/api/v1/shops/{id}",
    operationId: "updateShop",
    summary: "Update a shop",
    description:
      "Updates shop profile fields or status after service-layer authorization.",
    tags: ["Shops"],
    security: sessionCookieSecurityRequirement,
    request: {
      params: updateShopOpenApiParamsSchema,
      body: {
        required: true,
        content: {
          "application/json": {
            schema: updateShopOpenApiBodySchema,
          },
        },
      },
    },
    responses: {
      200: inlineSuccessResponse(
        "Shop updated successfully.",
        "Shop updated successfully.",
        updateShopResponseDataSchema,
      ),
      400: inlineApiErrorResponse("The shop id or request body is invalid."),
      401: inlineApiErrorResponse("Authentication is required."),
      403: inlineApiErrorResponse("The user is not allowed to update this shop."),
      404: inlineApiErrorResponse("The shop was not found."),
      500: inlineApiErrorResponse("The shop could not be updated."),
    },
  });
}
