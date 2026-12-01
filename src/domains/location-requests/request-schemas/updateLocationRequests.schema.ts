import { z } from "zod";

export const updateLocationRequestSchema = z
  .object({
    requested_name: z.string().trim().min(1).max(255).optional(),
    requested_type: z
      .enum(["country", "city", "district", "neighborhood"])
      .optional(),
    parent_location_id: z.uuid().nullable().optional(),
    country_code: z.string().length(2).optional(),
    latitude: z.number().nullable().optional(),
    longitude: z.number().nullable().optional(),
    status: z.enum(["pending", "confirmed", "rejected"]).optional(),
  })
  .refine(
    (data) =>
      data.requested_name !== undefined ||
      data.requested_type !== undefined ||
      data.parent_location_id !== undefined ||
      data.country_code !== undefined ||
      data.latitude !== undefined ||
      data.longitude !== undefined ||
      data.status !== undefined,
    {
      message: "At least one field must be provided.",
      path: ["requested_name"],
    },
  );

export type UpdateLocationRequest = z.infer<typeof updateLocationRequestSchema>;
