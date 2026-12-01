import { z } from "zod";

export const createLocationRequestSchema = z.object({
  requested_name: z.string().trim().min(1).max(255),
  requested_type: z.enum(["country", "city", "district", "neighborhood"]),
  parent_location_id: z.uuid().optional(),
  country_code: z.string().length(2),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
});

export type CreateLocationRequest = z.infer<typeof createLocationRequestSchema>;
