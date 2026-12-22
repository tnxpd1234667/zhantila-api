import { z } from "zod";

export const updateCategoryParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const updateCategorySchema = z.object({
  name: z.string().trim().min(1).max(255).optional(),
  is_public: z.boolean().optional(),
});

export type UpdateCategoryParams = z.infer<typeof updateCategoryParamsSchema>;
export type UpdateCategory = z.infer<typeof updateCategorySchema>;
