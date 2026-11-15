import { z } from "zod";

export const deleteShopFollowSchema = z.object({
  shop_id: z.uuid(),
});

export type DeleteShopFollow = z.infer<typeof deleteShopFollowSchema>;
