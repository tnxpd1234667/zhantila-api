import { z } from "zod";

export const getAllLocationRequestsSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100),
  page: z.coerce.number().int().min(1),
  search: z.string().trim().min(1).optional(),
  order: z.enum(["asc", "desc"]).default("desc"),
  requested_type: z
    .enum(["country", "city", "district", "neighborhood"])
    .optional(),
  parent_location_id: z.uuid().optional(),
  requested_by_user_id: z.uuid().optional(),
  status: z.enum(["pending", "confirmed", "rejected"]).optional(),
  country_code: z.string().length(2).optional(),
});

export const getOneLocationRequestSchema = z.object({
  location_request_id: z.uuid(),
});

export type GetAllLocationRequests = z.infer<
  typeof getAllLocationRequestsSchema
>;
export type GetOneLocationRequest = z.infer<typeof getOneLocationRequestSchema>;
