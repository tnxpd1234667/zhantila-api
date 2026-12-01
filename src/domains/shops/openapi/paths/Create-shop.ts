import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import {
  inlineApiErrorResponse,
  inlineSuccessResponse,
  sessionCookieSecurityRequirement,
} from "../../../../Infrastructure/openapi/Document";
import { createShopSchema } from "../../request-schemas/createShop.schema";
import { z } from "zod";

const createShopOpenApiBodySchema = createShopSchema.extend({
  display_name: createShopSchema.shape.display_name.describe(
    "Shop display name, trimmed to at most 255 characters.",
  ),
  description: createShopSchema.shape.description.describe(
    "Optional shop description.",
  ),
  status: createShopSchema.shape.status.describe(
    "Initial shop verification status.",
  ),
  is_closed: createShopSchema.shape.is_closed.describe(
    "Whether the shop is closed. Defaults to true.",
  ),
  owner_id: createShopSchema.shape.owner_id.describe(
    "UUID of the intended shop owner.",
  ),
});

const createShopResponseDataSchema = z.object({
  id: z.uuid().describe("Shop UUID."),
  display_name: z.string().describe("Shop display name."),
  description: z.string().optional().describe("Optional shop description."),
  status: z
    .enum(["unverified", "verified", "partner"])
    .describe("Shop verification status."),
  is_closed: z.boolean().describe("Whether the shop is closed."),
  owner_id: z.uuid().describe("UUID of the shop owner."),
  deleted_at: z
    .date()
    .optional()
    .describe("Soft-deletion timestamp, when present."),
  created_at: z.date().describe("Shop creation timestamp."),
  updated_at: z.date().describe("Shop last-update timestamp."),
});

export function registerCreateShopOpenAPI(registry: OpenAPIRegistry): void {
  registry.registerPath({
    method: "post",
    path: "/api/v1/shops",
    operationId: "createShop",
    summary: "Create a shop",
    description: "Creates a shop with the authenticated user as the actor.",
    tags: ["Shops"],
    security: sessionCookieSecurityRequirement,
    request: {
      body: {
        required: true,
        content: {
          "application/json": {
            schema: createShopOpenApiBodySchema,
          },
        },
      },
    },
    responses: {
      201: inlineSuccessResponse(
        "Shop created successfully.",
        "Shop created successfully.",
        createShopResponseDataSchema,
      ),
      400: inlineApiErrorResponse("The request body is invalid."),
      401: inlineApiErrorResponse("Authentication is required."),
      403: inlineApiErrorResponse("The user is not allowed to create a shop."),
      404: inlineApiErrorResponse("The authenticated user was not found."),
      500: inlineApiErrorResponse("The shop could not be created."),
    },
  });
}
