import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import {
  inlineApiErrorResponse,
  inlineSuccessResponse,
} from "../../../../Infrastructure/openapi/Document";
import { getAllLocationsSchema } from "../../request-schemas/getLocations.schema";

export function registerGetAllLocationsOpenAPI(registry: OpenAPIRegistry): void {
  const querySchema = getAllLocationsSchema.extend({
    limit: getAllLocationsSchema.shape.limit.describe(
      "Maximum number of matching location roots returned per page, from 1 to 100.",
    ),
    page: getAllLocationsSchema.shape.page.describe(
      "1-based page number.",
    ),
    order: getAllLocationsSchema.shape.order.describe(
      "Sort direction applied to root location names. Defaults to desc.",
    ),
    search: getAllLocationsSchema.shape.search.describe(
      "Optional case-insensitive text matched against location names.",
    ),
    type: getAllLocationsSchema.shape.type.describe(
      "Optional location type filter applied to matching nodes.",
    ),
    parent_location_id: getAllLocationsSchema.shape.parent_location_id.describe(
      "Optional UUID of a parent location whose hierarchy is returned.",
    ),
    country_code: getAllLocationsSchema.shape.country_code.describe(
      "Optional two-character country code filter applied to matching nodes.",
    ),
  });

  const buildLocationNodeSchema = (remainingDepth: number): z.ZodTypeAny => {
    const childLocations =
      remainingDepth <= 0
        ? z
            .array(z.object({}).strict())
            .max(0)
            .describe("No deeper child locations are defined by the hierarchy.")
        : z
            .array(buildLocationNodeSchema(remainingDepth - 1))
            .describe("Nested child locations.");

    return z.object({
      id: z.uuid().describe("Location UUID."),
      name: z.string().describe("Location name."),
      type: z
        .enum(["country", "district", "neighborhood"])
        .describe("Location type."),
      country_code: z.string().length(2).describe("ISO country code."),
      latitude: z.number().nullable().describe("Latitude, or null when unset."),
      longitude: z
        .number()
        .nullable()
        .describe("Longitude, or null when unset."),
      child_locations: childLocations,
    });
  };

  const locationNodeSchema = buildLocationNodeSchema(2);

  const dataSchema = z.object({
    data: z.array(locationNodeSchema).describe("Paginated root location hierarchies."),
    meta: z.object({
      page: z.number().int().describe("Current page number."),
      limit: z.number().int().describe("Page size limit."),
      total: z.number().int().describe("Total number of matching location roots."),
    }),
  });

  registry.registerPath({
    method: "get",
    path: "/api/v1/locations",
    operationId: "getAllLocations",
    summary: "Get all locations",
    description: "Returns paginated, filtered location hierarchies.",
    tags: ["Locations"],
    request: {
      query: querySchema,
    },
    responses: {
      200: inlineSuccessResponse(
        "Locations retrieved successfully.",
        "Locations retrieved successfully.",
        dataSchema,
      ),
      400: inlineApiErrorResponse("Bad request."),
      500: inlineApiErrorResponse("Internal server error."),
    },
  });
}
