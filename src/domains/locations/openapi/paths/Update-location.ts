import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import {
  inlineApiErrorResponse,
  inlineAtLeastOneFieldSchema,
  inlineSuccessResponse,
  sessionCookieSecurityRequirement,
} from "../../../../Infrastructure/openapi/Document";
import { getOneLocationSchema } from "../../request-schemas/getLocations.schema";
import { updateLocationSchema } from "../../request-schemas/updateLocations.schema";

export function registerUpdateLocationOpenAPI(registry: OpenAPIRegistry): void {
  const paramsSchema = getOneLocationSchema
    .pick({ location_id: true })
    .extend({
      location_id: getOneLocationSchema.shape.location_id.describe(
        "UUID of the location to update.",
      ),
    });

  const documentedBodySchema = updateLocationSchema.safeExtend({
    name: updateLocationSchema.shape.name.describe("Updated location name."),
    type: updateLocationSchema.shape.type.describe("Updated location type."),
    parent_location_id: updateLocationSchema.shape.parent_location_id.describe(
      "UUID of the new parent location, or null to clear the parent.",
    ),
    country_code: updateLocationSchema.shape.country_code.describe(
      "Updated two-character ISO country code.",
    ),
    latitude: updateLocationSchema.shape.latitude.describe(
      "Updated latitude, or null to clear it.",
    ),
    longitude: updateLocationSchema.shape.longitude.describe(
      "Updated longitude, or null to clear it.",
    ),
  });

  const bodySchema = inlineAtLeastOneFieldSchema(
    documentedBodySchema.shape,
  ).describe("At least one field must be provided.");

  const dataSchema = z.object({
    id: z.uuid().describe("Location UUID."),
    name: z.string().describe("Location name."),
    type: z
      .enum(["country", "district", "neighborhood"])
      .describe("Location type."),
    parent_location_id: z
      .uuid()
      .nullable()
      .describe("Parent location UUID, or null for a country."),
    country_code: z.string().length(2).describe("ISO country code."),
    latitude: z.number().nullable().describe("Latitude, or null when unset."),
    longitude: z.number().nullable().describe("Longitude, or null when unset."),
    created_at: z.iso.datetime().describe("Creation timestamp."),
    updated_at: z.iso.datetime().describe("Last update timestamp."),
  });

  registry.registerPath({
    method: "put",
    path: "/api/v1/locations/{location_id}",
    operationId: "updateLocation",
    summary: "Update a location",
    description: "Updates one or more fields of an existing location.",
    tags: ["Locations"],
    security: sessionCookieSecurityRequirement,
    request: {
      params: paramsSchema,
      body: {
        required: true,
        content: {
          "application/json": {
            schema: bodySchema,
          },
        },
      },
    },
    responses: {
      200: inlineSuccessResponse(
        "Location updated successfully.",
        "Location updated successfully.",
        dataSchema,
      ),
      400: inlineApiErrorResponse("Bad request."),
      401: inlineApiErrorResponse("Unauthorized."),
      403: inlineApiErrorResponse("Forbidden."),
      404: inlineApiErrorResponse("Location not found."),
      500: inlineApiErrorResponse("Internal server error."),
    },
  });
}
