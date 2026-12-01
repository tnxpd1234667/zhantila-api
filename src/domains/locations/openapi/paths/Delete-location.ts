import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import {
  inlineApiErrorResponse,
  inlineSuccessResponse,
  sessionCookieSecurityRequirement,
} from "../../../../Infrastructure/openapi/Document";
import { getOneLocationSchema } from "../../request-schemas/getLocations.schema";

export function registerDeleteLocationOpenAPI(registry: OpenAPIRegistry): void {
  const paramsSchema = getOneLocationSchema
    .pick({ location_id: true })
    .extend({
      location_id: getOneLocationSchema.shape.location_id.describe(
        "UUID of the location to delete.",
      ),
    });

  const dataSchema = z.object({
    deleted: z.boolean().describe("Whether a location was deleted."),
  });

  registry.registerPath({
    method: "delete",
    path: "/api/v1/locations/{location_id}",
    operationId: "deleteLocation",
    summary: "Delete a location",
    description: "Deletes a location by UUID.",
    tags: ["Locations"],
    security: sessionCookieSecurityRequirement,
    request: {
      params: paramsSchema,
    },
    responses: {
      200: inlineSuccessResponse(
        "Location deleted successfully.",
        "Location deleted successfully.",
        dataSchema,
      ),
      400: inlineApiErrorResponse("Bad request."),
      401: inlineApiErrorResponse("Unauthorized."),
      403: inlineApiErrorResponse("Forbidden."),
      500: inlineApiErrorResponse("Internal server error."),
    },
  });
}
