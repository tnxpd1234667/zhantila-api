import { z } from "zod";

export const createLocationSchema = z.object({
  name: z.string().trim().min(1).max(255),
  type: z.enum(["country", "district", "neighborhood"]),
  parent_location_id: z.uuid().optional(),
  country_code: z.string().length(2),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
});

export type CreateLocation = z.infer<typeof createLocationSchema>;
