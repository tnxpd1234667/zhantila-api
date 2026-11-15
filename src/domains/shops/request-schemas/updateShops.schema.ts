import { z } from "zod";

export const updateShopSchema = z
  .object({
    display_name: z.string().trim().min(1).max(255).optional(),
    description: z.string().optional(),
    status: z.enum(["unverified", "verified", "partner"]).optional(),
    is_closed: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.display_name !== undefined ||
      data.description !== undefined ||
      data.status !== undefined ||
      data.is_closed !== undefined,
    {
      message: "At least one field must be provided.",
      path: ["display_name"],
    },
  );

export type UpdateShop = z.infer<typeof updateShopSchema>;
