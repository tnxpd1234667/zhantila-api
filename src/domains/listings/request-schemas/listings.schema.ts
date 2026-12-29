import { z } from "zod";

export const listingTypeSchema = z.enum(["product", "service", "skill"]);
export const listingStatusSchema = z.enum([
  "draft",
  "pending_review",
  "published",
  "rejected",
  "archived",
  "suspended",
]);

const decimalPriceSchema = z
  .string()
  .trim()
  .regex(/^\d+(\.\d{1,2})?$/, "Price must be a non-negative decimal with up to 2 decimal places.")
  .refine((val) => Number(val) >= 0, "Price must be non-negative.");

export const wholesaleTierInputSchema = z.object({
  min_quantity: z.number().int().min(2),
  unit_price: decimalPriceSchema,
});

export const productInputSchema = z.object({
  unit_price: decimalPriceSchema,
  stock_quantity: z.number().int().min(0).default(1),
  bulk_only: z.boolean().default(false),
  min_order_quantity: z.number().int().min(1).default(1),
  wholesale_tiers: z.array(wholesaleTierInputSchema).max(20).optional(),
});

export const getAllListingsSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  order: z.enum(["asc", "desc"]).default("desc"),
  shop_id: z.uuid().optional(),
  category_id: z.uuid().optional(),
  listing_type: listingTypeSchema.optional(),
  listing_status: listingStatusSchema.optional(),
  search: z.string().trim().min(1).max(200).optional(),
});

export const listingIdParamsSchema = z.object({
  id: z.uuid(),
});

export const listingImageParamsSchema = z.object({
  id: z.uuid(),
  imageId: z.uuid(),
});

export const uploadListingImagesBodySchema = z.object({
  display_order: z.coerce.number().int().nonnegative().optional(),
});

export const createProductListingSchema = z.object({
  shop_id: z.uuid(),
  category_id: z.uuid().nullable().optional(),
  display_name: z.string().trim().min(1).max(255),
  description: z.string().trim().max(5000).nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(50)).max(20).nullable().optional(),
  listing_type: z.literal("product").default("product"),
  listing_status: z.enum(["draft", "pending_review", "published"]).default("draft"),
  is_reseller_program_active: z.boolean().default(false),
  product: productInputSchema,
});

export const updateListingSchema = z
  .object({
    category_id: z.uuid().nullable().optional(),
    display_name: z.string().trim().min(1).max(255).optional(),
    description: z.string().trim().max(5000).nullable().optional(),
    tags: z.array(z.string().trim().min(1).max(50)).max(20).nullable().optional(),
    listing_status: listingStatusSchema.optional(),
    is_reseller_program_active: z.boolean().optional(),
    product: productInputSchema.partial().optional(),
  })
  .refine(
    (data) =>
      data.category_id !== undefined ||
      data.display_name !== undefined ||
      data.description !== undefined ||
      data.tags !== undefined ||
      data.listing_status !== undefined ||
      data.is_reseller_program_active !== undefined ||
      data.product !== undefined,
    { message: "At least one field must be provided." },
  );

export type GetAllListingsQuery = z.infer<typeof getAllListingsSchema>;
export type CreateProductListingInput = z.infer<typeof createProductListingSchema>;
export type UpdateListingInput = z.infer<typeof updateListingSchema>;
