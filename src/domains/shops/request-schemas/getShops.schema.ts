import { z } from "zod";

const booleanQuerySchema = z.preprocess((value) => {
  if (typeof value === "string") {
    if (value === "true") return true;
    if (value === "false") return false;
  }

  return value;
}, z.boolean());

const getDeletedShopsSchema = z.preprocess((value) => {
  if (typeof value === "string") {
    if (value === "true") return true;
    if (value === "false") return false;
  }

  return value;
}, z.boolean().default(false));

export const getAllShopsSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100),
  page: z.coerce.number().int().min(1),
  order: z.enum(["asc", "desc"]).default("desc"),
  owner_id: z.uuid().optional(),
  status: z.enum(["unverified", "verified", "partner"]).optional(),
  is_closed: booleanQuerySchema.optional(),
});

export const getOneShopSchema = z.object({
  id: z.uuid(),
  getDeletedShops: getDeletedShopsSchema,
});

export type GetAllShops = z.infer<typeof getAllShopsSchema>;
export type GetOneShop = z.infer<typeof getOneShopSchema>;
