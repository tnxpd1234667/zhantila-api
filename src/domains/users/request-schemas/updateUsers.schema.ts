import { z } from "zod";

// An account preference is a snapshot, not a legacy location UUID.
export const userLocationPreferenceSchema = z.object({
  provider: z.literal("geoapify"),
  provider_place_id: z.string().trim().min(1).max(512),
  display_name: z.string().trim().min(1).max(255),
  formatted_address: z.string().trim().min(1).max(1000),
  city: z.string().max(255).nullable(),
  state: z.string().max(255).nullable(),
  country: z.string().max(255).nullable(),
  country_code: z.string().length(2).nullable(),
  latitude: z.number().finite().min(-90).max(90),
  longitude: z.number().finite().min(-180).max(180),
  result_type: z.string().max(100).nullable(),
  attribution: z.string().trim().min(1).max(255),
});

export const updateUserSchema = z
  .object({
    display_name: z.string().trim().min(1).max(255).optional(),
    location_id: z.uuid().optional(),
    location_preference: userLocationPreferenceSchema.nullable().optional(),
  })
  .refine(
    (data) =>
      data.display_name !== undefined ||
      data.location_id !== undefined ||
      data.location_preference !== undefined,
    {
      message: "At least one field must be provided.",
      path: ["display_name"],
    },
  );

export const updateUserRoleSchema = z.object({
  oldRoleName: z.string().trim().min(1).max(100),
  newRoleName: z.string().trim().min(1).max(100),
});

export const updateUserParamsSchema = z.object({
  id: z.uuid(),
});

export type UpdateUser = z.infer<typeof updateUserSchema>;
export type UpdateUserRole = z.infer<typeof updateUserRoleSchema>;
export type UpdateUserParams = z.infer<typeof updateUserParamsSchema>;
