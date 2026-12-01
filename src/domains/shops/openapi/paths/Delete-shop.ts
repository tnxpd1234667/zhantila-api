import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import {
  inlineApiErrorResponse,
  inlineSuccessResponse,
  sessionCookieSecurityRequirement,
} from "../../../../Infrastructure/openapi/Document";
import { getOneShopSchema } from "../../request-schemas/getShops.schema";

const deleteShopOpenApiParamsSchema = getOneShopSchema
  .pick({ id: true })
  .extend({
    id: getOneShopSchema.shape.id.describe("UUID of the shop to delete."),
  });

const deleteShopResponseDataSchema = z.object({
  deleted: z.boolean().describe("Whether the shop was soft-deleted."),
});

export function registerDeleteShopOpenAPI(registry: OpenAPIRegistry): void {
  registry.registerPath({
    method: "delete",
    path: "/api/v1/shops/{id}",
    operationId: "deleteShop",
    summary: "Delete a shop",
    description: "Soft-deletes a shop owned by the authenticated user.",
    tags: ["Shops"],
    security: sessionCookieSecurityRequirement,
    request: {
      params: deleteShopOpenApiParamsSchema,
    },
    responses: {
      200: inlineSuccessResponse(
        "Shop deleted successfully.",
        "Shop deleted successfully.",
        deleteShopResponseDataSchema,
      ),
      400: inlineApiErrorResponse("The shop id is invalid."),
      401: inlineApiErrorResponse("Authentication is required."),
      403: inlineApiErrorResponse("The user is not allowed to delete this shop."),
      404: inlineApiErrorResponse("The shop was not found."),
      500: inlineApiErrorResponse("The shop could not be deleted."),
    },
  });
}
