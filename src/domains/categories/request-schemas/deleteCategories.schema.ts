import { z } from "zod";

export const deleteCategorySchema = z.object({
  id: z.uuid(),
});

export type DeleteCategory = z.infer<typeof deleteCategorySchema>;
