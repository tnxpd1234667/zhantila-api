import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import {
  inlineApiErrorResponse,
  inlineAtLeastOneFieldSchema,
  inlineSuccessResponse,
  sessionCookieSecurityRequirement,
} from "../../../../Infrastructure/openapi/Document";
import { getOneLocationRequestSchema } from "../../request-schemas/getLocationRequests.schema";
import { updateLocationRequestSchema } from "../../request-schemas/updateLocationRequests.schema";
import type { UpdateLocationRequestResponse } from "../../response-schemas/updateLocationRequests.schema";

const pathSchema = getOneLocationRequestSchema
  .pick({ location_request_id: true })
  .extend({
    location_request_id: getOneLocationRequestSchema.shape.location_request_id.describe(
      "UUID of the location request to update.",
    ),
  });

const requestBodySchema = inlineAtLeastOneFieldSchema(
  updateLocationRequestSchema.shape,
).describe(
  "At least one of requested_name, requested_type, parent_location_id, country_code, latitude, longitude, or status must be provided.",
);

const responseDataSchema: z.ZodType<UpdateLocationRequestResponse> = z.object({
  id: z.uuid().describe("Unique identifier of the location request."),
  requested_name: z.string().describe("Updated location request name."),
  requested_type: z
    .enum(["country", "city", "district", "neighborhood"])
    .describe("Updated location hierarchy type."),
  parent_location_id: z
    .uuid()
    .nullable()
    .describe("UUID of the parent location, or null when cleared."),
  country_code: z.string().length(2).describe("Two-character country code."),
  latitude: z.number().nullable().describe("Updated latitude, or null."),
  longitude: z.number().nullable().describe("Updated longitude, or null."),
  status: z
    .enum(["pending", "confirmed", "rejected"])
    .describe("Current review status of the location request."),
  requested_by_user_id: z.uuid().describe("UUID of the requesting user."),
  created_at: z.date().describe("Creation timestamp in date-time format."),
  updated_at: z.date().describe("Last update timestamp in date-time format."),
});

export function registerUpdateLocationRequestOpenAPI(
  registry: OpenAPIRegistry,
): void {
  registry.registerPath({
    method: "patch",
    path: "/api/v1/location-requests/{location_request_id}",
    operationId: "updateLocationRequest",
    summary: "Update a location request",
    description:
      "Updates one or more fields of a location request for an authenticated requester.",
    tags: ["Location Requests"],
    security: sessionCookieSecurityRequirement,
    request: {
      params: pathSchema,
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
      200: inlineSuccessResponse(
        "The location request was updated.",
        "Location request updated successfully.",
        responseDataSchema,
      ),
      400: inlineApiErrorResponse("The location request update payload is invalid."),
      401: inlineApiErrorResponse("Authentication is required."),
      403: inlineApiErrorResponse(
        "The authenticated user lacks permission to update this location request.",
      ),
      404: inlineApiErrorResponse("The requested location request was not found."),
      500: inlineApiErrorResponse("The location request could not be updated."),
    },
  });
}
