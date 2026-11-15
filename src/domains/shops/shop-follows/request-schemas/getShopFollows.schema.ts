import { z } from "zod";

export const getShopFollowersSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100),
  page: z.coerce.number().int().min(1),
  order: z.enum(["asc", "desc"]).default("desc"),
  shop_id: z.uuid(),
});

export const getUserFollowingSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100),
  page: z.coerce.number().int().min(1),
  order: z.enum(["asc", "desc"]).default("desc"),
});

export const isFollowingShopSchema = z.object({
  shop_id: z.uuid(),
});

export type GetShopFollowers = z.infer<typeof getShopFollowersSchema>;
export type GetUserFollowing = z.infer<typeof getUserFollowingSchema>;
export type IsFollowingShop = z.infer<typeof isFollowingShopSchema>;
