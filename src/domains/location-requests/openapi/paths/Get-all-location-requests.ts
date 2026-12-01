import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import {
  inlineApiErrorResponse,
  inlineSuccessResponse,
  sessionCookieSecurityRequirement,
} from "../../../../Infrastructure/openapi/Document";
import { getAllLocationRequestsSchema } from "../../request-schemas/getLocationRequests.schema";
import type {
  GetAllLocationRequestsResponse,
  GetLocationRequestResponse,
} from "../../response-schemas/getLocationRequests.schema";

const querySchema = getAllLocationRequestsSchema.extend({
  limit: getAllLocationRequestsSchema.shape.limit.describe(
    "Required maximum number of location requests returned per page, from 1 to 100.",
  ),
  page: getAllLocationRequestsSchema.shape.page.describe(
    "Required 1-based page number.",
  ),
  search: getAllLocationRequestsSchema.shape.search.describe(
    "Optional non-empty text matched against requested_name after trimming.",
  ),
  order: getAllLocationRequestsSchema.shape.order.describe(
    "Optional creation-date sort direction. Defaults to desc.",
  ),
  requested_type: getAllLocationRequestsSchema.shape.requested_type.describe(
    "Optional requested location hierarchy type filter.",
  ),
  parent_location_id: getAllLocationRequestsSchema.shape.parent_location_id.describe(
    "Optional UUID filter for the parent location.",
  ),
  requested_by_user_id: getAllLocationRequestsSchema.shape.requested_by_user_id.describe(
    "Optional UUID filter for the requesting user.",
  ),
  status: getAllLocationRequestsSchema.shape.status.describe(
    "Optional review status filter.",
  ),
  country_code: getAllLocationRequestsSchema.shape.country_code.describe(
    "Optional two-character country code filter.",
  ),
});

const locationRequestDataSchema: z.ZodType<GetLocationRequestResponse> = z.object({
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

const responseDataSchema: z.ZodType<GetAllLocationRequestsResponse> = z.object({
  data: z.array(locationRequestDataSchema).describe("Location requests on this page."),
  meta: z
    .object({
      page: z.number().int().describe("Current 1-based page number."),
      limit: z.number().int().describe("Maximum number of items per page."),
      total: z.number().int().describe("Total number of matching location requests."),
    })
    .describe("Pagination metadata."),
});

export function registerGetAllLocationRequestsOpenAPI(
  registry: OpenAPIRegistry,
): void {
  registry.registerPath({
    method: "get",
    path: "/api/v1/location-requests",
    operationId: "getAllLocationRequests",
    summary: "Search location requests",
    description:
      "Returns a paginated, filtered list of location requests for an authenticated requester.",
    tags: ["Location Requests"],
    security: sessionCookieSecurityRequirement,
    request: {
      query: querySchema,
    },
    responses: {
      200: inlineSuccessResponse(
        "Location requests retrieved successfully.",
        "Location requests retrieved successfully.",
        responseDataSchema,
      ),
      400: inlineApiErrorResponse("The location request query is invalid."),
      401: inlineApiErrorResponse("Authentication is required."),
      403: inlineApiErrorResponse(
        "The authenticated user lacks permission to read these location requests.",
      ),
      500: inlineApiErrorResponse("The location requests could not be retrieved."),
    },
  });
}
