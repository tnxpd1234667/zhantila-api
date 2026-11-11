import { z } from "zod";

export const createShopResponse = z.object({
  id: z.uuid(),
  display_name: z.string(),
  description: z.string().optional(),
  status: z.enum(["unverified", "verified", "partner"]),
  is_closed: z.boolean(),
  owner_id: z.uuid(),
  deleted_at: z.date().optional(),
  created_at: z.date(),
  updated_at: z.date(),
});

export type CreateShopResponse = z.infer<typeof createShopResponse>;
