import { z } from "zod";

export const followShopSchema = z.object({
  shop_id: z.uuid(),
});

export type FollowShop = z.infer<typeof followShopSchema>;
