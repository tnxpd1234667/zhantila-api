import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import {
  inlineApiErrorResponse,
  inlineSuccessResponse,
} from "../../../../Infrastructure/openapi/Document";
import { getOneLocationSchema } from "../../request-schemas/getLocations.schema";

export function registerGetOneLocationOpenAPI(registry: OpenAPIRegistry): void {
  const paramsSchema = getOneLocationSchema
    .pick({ location_id: true })
    .extend({
      location_id: getOneLocationSchema.shape.location_id.describe(
        "UUID of the location to retrieve.",
      ),
    });

  const locationSchema = z.object({
    id: z.uuid().describe("Location UUID."),
    name: z.string().describe("Location name."),
    type: z
      .enum(["country", "district", "neighborhood"])
      .describe("Location type."),
    country_code: z.string().length(2).describe("ISO country code."),
    latitude: z.number().nullable().describe("Latitude, or null when unset."),
    longitude: z.number().nullable().describe("Longitude, or null when unset."),
    parent_location: z
      .object({
        id: z.uuid().describe("Parent location UUID."),
        name: z.string().describe("Parent location name."),
      })
      .nullable()
      .describe("Parent location summary, or null for a root location."),
  });

  const dataSchema = locationSchema
    .nullable()
    .describe("The requested location, or null when no location matches.");

  registry.registerPath({
    method: "get",
    path: "/api/v1/locations/{location_id}",
    operationId: "getOneLocation",
    summary: "Get one location",
    description: "Returns a location by UUID, or null when it does not exist.",
    tags: ["Locations"],
    request: {
      params: paramsSchema,
    },
    responses: {
      200: inlineSuccessResponse(
        "Location retrieved successfully.",
        "Location retrieved successfully.",
        dataSchema,
      ),
      400: inlineApiErrorResponse("Bad request."),
      500: inlineApiErrorResponse("Internal server error."),
    },
  });
}
