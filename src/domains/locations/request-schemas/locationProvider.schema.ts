import { z } from "zod";

export const searchLocationsQuerySchema = z.object({
  q: z.string().trim().min(2, "Search query must be at least 2 characters.").max(120),
  limit: z.coerce.number().int().min(1).max(10).default(5),
  country_code: z
    .string()
    .trim()
    .length(2, "country_code must be a 2-letter ISO code.")
    .transform((v) => v.toUpperCase())
    .optional(),
});

export const lookupLocationQuerySchema = z
  .object({
    place_id: z.string().trim().min(1).max(512).optional(),
    lat: z.coerce.number().min(-90).max(90).optional(),
    lon: z.coerce.number().min(-180).max(180).optional(),
  })
  .refine(
    (data) => {
      const hasLat = data.lat !== undefined;
      const hasLon = data.lon !== undefined;
      if (hasLat !== hasLon) return false;
      return Boolean(data.place_id) || (hasLat && hasLon);
    },
    {
      message: "Provide either place_id or both lat and lon (not partial coordinates).",
    },
  );

export type SearchLocationsQuery = z.infer<typeof searchLocationsQuerySchema>;
export type LookupLocationQuery = z.infer<typeof lookupLocationQuerySchema>;
