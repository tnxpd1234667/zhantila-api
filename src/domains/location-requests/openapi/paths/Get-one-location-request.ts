import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import {
  inlineApiErrorResponse,
  inlineSuccessResponse,
  sessionCookieSecurityRequirement,
} from "../../../../Infrastructure/openapi/Document";
import { getOneLocationRequestSchema } from "../../request-schemas/getLocationRequests.schema";
import type { GetOneLocationRequestResponse } from "../../response-schemas/getLocationRequests.schema";

const pathSchema = getOneLocationRequestSchema
  .pick({ location_request_id: true })
  .extend({
    location_request_id: getOneLocationRequestSchema.shape.location_request_id.describe(
      "UUID of the location request to retrieve.",
    ),
  });

const responseDataSchema: z.ZodType<GetOneLocationRequestResponse> = z.object({
  id: z.uuid().describe("Unique identifier of the location request."),
  requested_name: z.string().describe("Requested location name."),
  requested_type: z
    .enum(["country", "city", "district", "neighborhood"])
    .describe("Requested location hierarchy type."),
  parent_location: z
    .object({
      id: z.uuid().describe("Unique identifier of the parent location."),
      name: z.string().describe("Name of the parent location."),
    })
    .nullable()
    .describe("Parent location summary, or null when unavailable."),
  country_code: z.string().length(2).describe("Two-character country code."),
  latitude: z.number().nullable().describe("Requested latitude, or null."),
  longitude: z.number().nullable().describe("Requested longitude, or null."),
  status: z
    .enum(["pending", "confirmed", "rejected"])
    .describe("Current review status of the location request."),
  requested_by_user_id: z
    .uuid()
    .nullable()
    .describe("UUID of the requesting user, or null when unavailable."),
  requested_by_user: z
    .object({
      id: z.uuid().describe("Unique identifier of the requesting user."),
      display_name: z.string().describe("Display name of the requesting user."),
    })
    .nullable()
    .describe("Requesting user summary, or null when unavailable."),
  created_at: z.date().describe("Creation timestamp in date-time format."),
  updated_at: z.date().describe("Last update timestamp in date-time format."),
});

export function registerGetOneLocationRequestOpenAPI(
  registry: OpenAPIRegistry,
): void {
  registry.registerPath({
    method: "get",
    path: "/api/v1/location-requests/{location_request_id}",
    operationId: "getOneLocationRequest",
    summary: "Get one location request",
    description: "Returns one location request for an authenticated requester.",
    tags: ["Location Requests"],
    security: sessionCookieSecurityRequirement,
    request: {
      params: pathSchema,
    },
    responses: {
      200: inlineSuccessResponse(
        "The location request was retrieved.",
        "Location request retrieved successfully.",
        responseDataSchema,
      ),
      400: inlineApiErrorResponse("The location request id is invalid."),
      401: inlineApiErrorResponse("Authentication is required."),
      403: inlineApiErrorResponse(
        "The authenticated user lacks permission to read this location request.",
      ),
      404: inlineApiErrorResponse("The requested location request was not found."),
      500: inlineApiErrorResponse("The location request could not be retrieved."),
    },
  });
}
