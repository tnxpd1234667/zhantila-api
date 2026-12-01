import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import {
  inlineApiErrorResponse,
  inlineSuccessResponse,
  sessionCookieSecurityRequirement,
} from "../../../../Infrastructure/openapi/Document";
import { getOneLocationRequestSchema } from "../../request-schemas/getLocationRequests.schema";

const pathSchema = getOneLocationRequestSchema
  .pick({ location_request_id: true })
  .extend({
    location_request_id: getOneLocationRequestSchema.shape.location_request_id.describe(
      "UUID of the location request to delete.",
    ),
  });

const responseDataSchema = z
  .boolean()
  .describe("Whether the location request was deleted.");

export function registerDeleteLocationRequestOpenAPI(
  registry: OpenAPIRegistry,
): void {
  registry.registerPath({
    method: "delete",
    path: "/api/v1/location-requests/{location_request_id}",
    operationId: "deleteLocationRequest",
    summary: "Delete a location request",
    description: "Deletes a location request for an authenticated requester.",
    tags: ["Location Requests"],
    security: sessionCookieSecurityRequirement,
    request: {
      params: pathSchema,
    },
    responses: {
      200: inlineSuccessResponse(
        "The location request was deleted.",
        "Location request deleted successfully.",
        responseDataSchema,
      ),
      400: inlineApiErrorResponse("The location request id is invalid."),
      401: inlineApiErrorResponse("Authentication is required."),
      403: inlineApiErrorResponse(
        "The authenticated user lacks permission to delete this location request.",
      ),
      404: inlineApiErrorResponse("The requested location request was not found."),
      500: inlineApiErrorResponse("The location request could not be deleted."),
    },
  });
}
