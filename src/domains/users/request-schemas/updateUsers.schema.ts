import { z } from "zod";

export const updateUserSchema = z
  .object({
    display_name: z.string().trim().min(1).max(255).optional(),
    location_id: z.uuid().optional(),
  })
  .refine(
    (data) =>
      data.display_name !== undefined || data.location_id !== undefined,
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
