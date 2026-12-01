import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import {
  inlineApiErrorResponse,
  inlineSuccessResponse,
} from "../../../../Infrastructure/openapi/Document";
import { getAllShopsSchema } from "../../request-schemas/getShops.schema";

const getAllShopsOpenApiQuerySchema = getAllShopsSchema.extend({
  limit: getAllShopsSchema.shape.limit.describe(
    "Required maximum number of shops returned per page, from 1 to 100.",
  ),
  page: getAllShopsSchema.shape.page.describe(
    "Required 1-based page number.",
  ),
  order: getAllShopsSchema.shape.order.describe(
    "Creation-date sort direction. Defaults to desc.",
  ),
  owner_id: getAllShopsSchema.shape.owner_id.describe(
    "Optional UUID used to return only shops owned by this user.",
  ),
  status: getAllShopsSchema.shape.status.describe(
    "Optional shop verification status filter.",
  ),
  is_closed: getAllShopsSchema.shape.is_closed.describe(
    "Optional boolean closed-state filter. Accepts true or false.",
  ),
});

const shopResponseDataSchema = z.object({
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

export function registerGetAllShopsOpenAPI(registry: OpenAPIRegistry): void {
  registry.registerPath({
    method: "get",
    path: "/api/v1/shops",
    operationId: "getAllShops",
    summary: "List shops",
    description: "Returns a plain array of non-deleted shops for the supplied filters.",
    tags: ["Shops"],
    request: {
      query: getAllShopsOpenApiQuerySchema,
    },
    responses: {
      200: inlineSuccessResponse(
        "Shops retrieved successfully.",
        "Shops retrieved successfully.",
        z.array(shopResponseDataSchema),
      ),
      400: inlineApiErrorResponse("The request query is invalid."),
      500: inlineApiErrorResponse("The shops could not be retrieved."),
    },
  });
}
