import { z } from "zod";

export const returnPolicyTypeSchema = z.enum([
  "free_return",
  "no_return",
  "penalty_return",
]);

export const deliveryPricingSettingsSchema = z.object({
  rate_per_meter: z.string().regex(/^\d+(?:\.\d{1,6})?$/, "Up to 6 decimals allowed"),
  currency: z.string().trim().length(3).default("ETB"),
  active: z.boolean().default(true),
  policy_version: z.number().int().min(1).default(1),
});

export const returnPolicySettingsSchema = z.object({
  policy_type: returnPolicyTypeSchema,
  penalty_amount: z
    .string()
    .regex(/^\d+(?:\.\d{1,2})?$/)
    .nullable()
    .optional(),
  penalty_percent: z
    .string()
    .regex(/^\d{1,3}(?:\.\d{1,2})?$/)
    .nullable()
    .optional(),
  currency: z.string().trim().length(3).default("ETB"),
  active: z.boolean().default(true),
  policy_version: z.number().int().min(1).default(1),
});

export const deliveryQuoteSchema = z
  .object({
    shop_id: z.uuid().optional(),
    origin_lat: z.number().finite().min(-90).max(90).optional(),
    origin_lng: z.number().finite().min(-180).max(180).optional(),
    delivery_lat: z.number().finite().min(-90).max(90),
    delivery_lng: z.number().finite().min(-180).max(180),
  })
  .refine(
    (v) =>
      Boolean(v.shop_id) ||
      (v.origin_lat !== undefined && v.origin_lng !== undefined),
    {
      message: "Provide shop_id (preferred) or both origin_lat and origin_lng.",
    },
  );

export const fulfillmentStatusSchema = z.enum([
  "pending",
  "assigned",
  "dispatched",
  "in_transit",
  "delivered",
  "delivery_failed",
  "returned",
]);

export const updateFulfillmentSchema = z.object({
  status: fulfillmentStatusSchema,
  courier_name: z.string().trim().max(120).nullable().optional(),
  tracking_reference: z.string().trim().max(120).nullable().optional(),
  note: z.string().trim().max(500).nullable().optional(),
  latitude: z.number().finite().min(-90).max(90).nullable().optional(),
  longitude: z.number().finite().min(-180).max(180).nullable().optional(),
  event_key: z.string().trim().min(1).max(128).optional(),
});

export const createReturnRequestSchema = z.object({
  reason: z.string().trim().min(3).max(1000),
});

export const resolveReturnRequestSchema = z.object({
  decision: z.enum(["approved", "rejected", "refund_pending", "refunded"]),
  resolution_note: z.string().trim().max(1000).nullable().optional(),
});

export const orderIdParamSchema = z.object({
  orderId: z.uuid(),
});

export const returnIdParamSchema = z.object({
  returnId: z.uuid(),
});

export type DeliveryPricingSettings = z.infer<typeof deliveryPricingSettingsSchema>;
export type ReturnPolicySettings = z.infer<typeof returnPolicySettingsSchema>;
export type DeliveryQuoteInput = z.infer<typeof deliveryQuoteSchema>;
export type UpdateFulfillmentInput = z.infer<typeof updateFulfillmentSchema>;
export type CreateReturnRequestInput = z.infer<typeof createReturnRequestSchema>;
export type ResolveReturnRequestInput = z.infer<typeof resolveReturnRequestSchema>;
