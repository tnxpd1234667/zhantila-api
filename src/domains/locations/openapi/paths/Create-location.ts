import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import {
  inlineApiErrorResponse,
  inlineSuccessResponse,
  sessionCookieSecurityRequirement,
} from "../../../../Infrastructure/openapi/Document";
import { createLocationSchema } from "../../request-schemas/createLocations.schema";

export function registerCreateLocationOpenAPI(registry: OpenAPIRegistry): void {
  const bodySchema = createLocationSchema.extend({
    name: createLocationSchema.shape.name.describe("Location name."),
    type: createLocationSchema.shape.type.describe("Location type."),
    parent_location_id: createLocationSchema.shape.parent_location_id.describe(
      "UUID of the parent location. Required for districts and neighborhoods.",
    ),
    country_code: createLocationSchema.shape.country_code.describe(
      "Two-character ISO country code.",
    ),
    latitude: createLocationSchema.shape.latitude.describe(
      "Optional latitude of the location.",
    ),
    longitude: createLocationSchema.shape.longitude.describe(
      "Optional longitude of the location.",
    ),
  });

  const dataSchema = z.object({
    id: z.uuid().describe("Created location UUID."),
    name: z.string().describe("Location name."),
    type: z
      .enum(["country", "district", "neighborhood"])
      .describe("Location type."),
    parent_location_id: z
      .uuid()
      .nullable()
      .describe("Parent location UUID, or null for a country."),
    country_code: z.string().length(2).describe("ISO country code."),
    latitude: z.string().nullable().describe("Stored latitude, or null when unset."),
    longitude: z
      .string()
      .nullable()
      .describe("Stored longitude, or null when unset."),
    created_at: z.iso.datetime().describe("Creation timestamp."),
    updated_at: z.iso.datetime().describe("Last update timestamp."),
  });

  registry.registerPath({
    method: "post",
    path: "/api/v1/locations",
    operationId: "createLocation",
    summary: "Create a location",
    description: "Creates a country, district, or neighborhood location.",
    tags: ["Locations"],
    security: sessionCookieSecurityRequirement,
    request: {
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
      201: inlineSuccessResponse(
        "Location created successfully.",
        "Location created successfully.",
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
