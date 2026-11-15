export interface GetShopFollowersParams {
  limit: number;
  page: number;
  order: "asc" | "desc";
  shopId: string;
}

export interface GetUserFollowingParams {
  limit: number;
  page: number;
  order: "asc" | "desc";
}

export interface GetUserFollowingRepositoryParams
  extends GetUserFollowingParams {
  userId: string;
}

export interface IsUserFollowingParams {
  userId: string;
  shopId: string;
}

export interface ShopFollowerRecord {
  id: string;
  user_id: string;
  followed_at: Date;
}

export interface ShopFollowingRecord {
  id: string;
  shop_id: string;
  followed_at: Date;
}
