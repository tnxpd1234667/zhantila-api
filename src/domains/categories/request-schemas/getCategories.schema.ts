import { z } from "zod";

const booleanQuerySchema = z.preprocess((value) => {
  if (typeof value === "string") {
    if (value === "true") return true;
    if (value === "false") return false;
  }

  return value;
}, z.boolean().default(false));

export const getOneCategorySchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const getAllCategoriesSchema = z
  .object({
    page: z.coerce.number().int().min(1),
    limit: z.coerce.number().int().min(1).max(100),
    search: z.string().trim().min(1).optional(),
    sort: z.enum(["created_at"]),
    order: z.enum(["asc", "desc"]).default("desc"),
    is_public: booleanQuerySchema,
    shop_id: z.coerce.number().int().positive().optional(),
  })
  .refine((data) => data.shop_id === undefined || data.is_public === false, {
    message: "is_public must be false when shop_id is provided.",
    path: ["is_public"],
  });

export type GetOneCategory = z.infer<typeof getOneCategorySchema>;
export type GetAllCategories = z.infer<typeof getAllCategoriesSchema>;
