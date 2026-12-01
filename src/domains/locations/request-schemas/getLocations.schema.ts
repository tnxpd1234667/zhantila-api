import { z } from "zod";

export const getAllLocationsSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100),
  page: z.coerce.number().int().min(1),
  order: z.enum(["asc", "desc"]).default("desc"),
  search: z.string().trim().min(1).optional(),
  type: z.enum(["country", "district", "neighborhood"]).optional(),
  parent_location_id: z.uuid().optional(),
  country_code: z.string().length(2).optional(),
});

export const getOneLocationSchema = z.object({
  location_id: z.uuid(),
});

export type GetAllLocations = z.infer<typeof getAllLocationsSchema>;
export type GetOneLocation = z.infer<typeof getOneLocationSchema>;
