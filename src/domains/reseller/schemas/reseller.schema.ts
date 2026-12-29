import { z } from "zod";

export const updateListingCommissionSchema = z.object({
  is_reseller_program_active: z.boolean(),
  commission_percent: z
    .string()
    .regex(/^\d{1,3}(?:\.\d{1,2})?$/, "Percent must be 0.00 to 100.00")
    .refine((v) => {
      const n = Number(v);
      return Number.isFinite(n) && n >= 0 && n <= 100;
    }, "Commission percent must be between 0 and 100")
    .nullable()
    .optional(),
});

export const createReferralLinkSchema = z.object({
  listing_id: z.uuid(),
});

export const recordAttributionSchema = z.object({
  code: z.string().trim().min(3).max(64),
});

export const listingIdParamSchema = z.object({
  listingId: z.uuid(),
});

export const shopIdParamSchema = z.object({
  shopId: z.uuid(),
});

export type UpdateListingCommissionInput = z.infer<typeof updateListingCommissionSchema>;
export type CreateReferralLinkInput = z.infer<typeof createReferralLinkSchema>;
export type RecordAttributionInput = z.infer<typeof recordAttributionSchema>;
