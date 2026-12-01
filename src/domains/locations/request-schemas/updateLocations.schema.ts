import { z } from "zod";

export const updateLocationSchema = z
  .object({
    name: z.string().trim().min(1).max(255).optional(),
    type: z.enum(["country", "district", "neighborhood"]).optional(),
    parent_location_id: z.uuid().nullable().optional(),
    country_code: z.string().length(2).optional(),
    latitude: z.number().nullable().optional(),
    longitude: z.number().nullable().optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.type !== undefined ||
      data.parent_location_id !== undefined ||
      data.country_code !== undefined ||
      data.latitude !== undefined ||
      data.longitude !== undefined,
    {
      message: "At least one field must be provided.",
      path: ["name"],
    },
  );

export type UpdateLocation = z.infer<typeof updateLocationSchema>;
