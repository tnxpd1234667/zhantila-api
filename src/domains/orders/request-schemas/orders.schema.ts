import { z } from "zod";

export const orderStatusSchema = z.enum([
  "pending",
  "confirmed",
  "preparing",
  "ready",
  "completed",
  "cancelled",
]);

export const createOrderItemSchema = z.object({
  listing_id: z.uuid(),
  quantity: z.number().int().min(1).max(10000),
});

export const createOrderAddressSchema = z.object({
  country: z.string().trim().min(1).max(120),
  state: z.string().trim().min(1).max(120),
  neighborhood: z.string().trim().min(1).max(255),
  latitude: z.number().finite().min(-90).max(90),
  longitude: z.number().finite().min(-180).max(180),
});

export const createOrderSchema = z.object({
  shop_id: z.uuid(),
  idempotency_key: z.string().trim().min(1).max(128).optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
  items: z.array(createOrderItemSchema).min(1).max(50),
  delivery_mode: z.enum(["delivery", "pickup"]).optional(),
  delivery_address: createOrderAddressSchema.optional(),
  origin_lat: z.number().finite().min(-90).max(90).optional(),
  origin_lng: z.number().finite().min(-180).max(180).optional(),
  expected_delivery_fee: z.string().regex(/^\d+(?:\.\d{1,2})?$/).optional(),
  expected_policy_version: z.number().int().min(1).optional(),
});

export const listOrdersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  order_status: orderStatusSchema.optional(),
});

export const sellerOrdersParamsSchema = z.object({
  shopId: z.uuid(),
});

export const orderIdParamsSchema = z.object({
  id: z.uuid(),
});

export const updateOrderStatusSchema = z.object({
  order_status: orderStatusSchema,
  cancel_reason: z.string().trim().max(500).optional(),
});

export const cancelOrderSchema = z.object({
  reason: z.string().trim().max(500).optional(),
});

export const initiatePaymentSchema = z.object({
  return_url: z.string().url().max(1000).optional(),
});

export const verifyPaymentParamsSchema = z.object({
  id: z.uuid(),
  txRef: z.string().trim().min(1).max(128),
});

export type CreateOrderInput = z.infer<typeof createOrderSchema>;
export type ListOrdersQuery = z.infer<typeof listOrdersQuerySchema>;
export type UpdateOrderStatusInput = z.infer<typeof updateOrderStatusSchema>;
export type CancelOrderInput = z.infer<typeof cancelOrderSchema>;
export type InitiatePaymentInputDto = z.infer<typeof initiatePaymentSchema>;
