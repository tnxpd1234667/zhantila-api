export interface GetShopFollowersResponse {
  id: string;
  user: {
    id: string;
    display_name: string;
  };
  followed_at: Date;
}

export interface GetUserFollowingResponse {
  id: string;
  shop: {
    id: string;
    display_name: string;
  };
  followed_at: Date;
}

export type IsFollowingShopResponse = boolean;
