import { z } from "zod";

export const deleteCategorySchema = z.object({
  id: z.coerce.number().int().positive(),
});

export type DeleteCategory = z.infer<typeof deleteCategorySchema>;
