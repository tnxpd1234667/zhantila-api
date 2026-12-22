import { z } from "zod";

export const createCategorySchema = z
  .object({
    name: z.string().trim().min(1).max(255),
    is_public: z.boolean().default(false),
    shop_id: z.number().optional(),
  })
  .refine((data) => data.shop_id === undefined || data.is_public === false, {
    message: "is_public must be false when shop_id is provided.",
    path: ["is_public"],
  });

export type CreateCategory = z.infer<typeof createCategorySchema>;
