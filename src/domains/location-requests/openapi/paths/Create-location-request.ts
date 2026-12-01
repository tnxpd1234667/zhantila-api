import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import {
  inlineApiErrorResponse,
  inlineSuccessResponse,
  sessionCookieSecurityRequirement,
} from "../../../../Infrastructure/openapi/Document";
import { createLocationRequestSchema } from "../../request-schemas/createLocationRequests.schema";
import type { CreateLocationRequestsResponse } from "../../response-schemas/createLocationRequests.schema";

const requestBodySchema = createLocationRequestSchema.extend({
  requested_name: createLocationRequestSchema.shape.requested_name.describe(
    "Requested location name after trimming, from 1 to 255 characters.",
  ),
  requested_type: createLocationRequestSchema.shape.requested_type.describe(
    "Requested location hierarchy type.",
  ),
  parent_location_id: createLocationRequestSchema.shape.parent_location_id.describe(
    "Optional UUID of the parent location. Its country code must match country_code.",
  ),
  country_code: createLocationRequestSchema.shape.country_code.describe(
    "Two-character country code for the requested location.",
  ),
  latitude: createLocationRequestSchema.shape.latitude.describe(
    "Optional latitude of the requested location.",
  ),
  longitude: createLocationRequestSchema.shape.longitude.describe(
    "Optional longitude of the requested location.",
  ),
});

const responseDataSchema: z.ZodType<CreateLocationRequestsResponse> = z.object({
  id: z.uuid().describe("Unique identifier of the location request."),
  requested_name: z.string().describe("Requested location name."),
  requested_type: z
    .enum(["country", "city", "district", "neighborhood"])
    .describe("Requested location hierarchy type."),
  parent_location: z
    .uuid()
    .nullable()
    .describe("UUID of the parent location, or null for a country request."),
  country_code: z.string().length(2).describe("Two-character country code."),
  latitude: z.number().nullable().describe("Requested latitude, or null."),
  longitude: z.number().nullable().describe("Requested longitude, or null."),
  status: z
    .enum(["pending", "confirmed", "rejected"])
    .describe("Current review status of the location request."),
  requested_by_user: z
    .uuid()
    .nullable()
    .describe("UUID of the requesting user, or null when unavailable."),
});

export function registerCreateLocationRequestOpenAPI(
  registry: OpenAPIRegistry,
): void {
  registry.registerPath({
    method: "post",
    path: "/api/v1/location-requests",
    operationId: "createLocationRequest",
    summary: "Create a location request",
    description: "Creates a pending location request for an authenticated user.",
    tags: ["Location Requests"],
    security: sessionCookieSecurityRequirement,
    request: {
      body: {
        required: true,
        content: {
          "application/json": {
            schema: requestBodySchema,
          },
        },
      },
    },
    responses: {
      201: inlineSuccessResponse(
        "The location request was created.",
        "Location request created successfully.",
        responseDataSchema,
      ),
      400: inlineApiErrorResponse("The location request payload is invalid."),
      401: inlineApiErrorResponse("Authentication is required."),
      403: inlineApiErrorResponse(
        "The authenticated user lacks permission to create location requests.",
      ),
      404: inlineApiErrorResponse("The requested parent location was not found."),
      500: inlineApiErrorResponse("The location request could not be created."),
    },
  });
}
