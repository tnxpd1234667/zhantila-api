import { z } from "zod";

export const createShopSchema = z.object({
  display_name: z.string().trim().max(255),
  description: z.string().optional(),
  status: z.enum(["unverified", "verified", "partner"]),
  is_closed: z.boolean().default(true),
  owner_id: z.uuid(),
});

export type CreateShop = z.infer<typeof createShopSchema>;
