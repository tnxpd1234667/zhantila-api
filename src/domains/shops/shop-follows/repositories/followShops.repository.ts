import type { Transaction } from "sequelize";
import { ShopFollows } from "../../../../Infrastructure/postgres-sequelize/models/ShopFollows";
import type { FollowShopResponse } from "../response-schemas/followShops.schema";

export interface FollowShopRepositoryPayload {
  user_id: string;
  shop_id: string;
}

export class FollowShopsRepository {
  async followShop(
    payload: FollowShopRepositoryPayload,
    transaction: Transaction,
  ): Promise<FollowShopResponse> {
    const follow = await ShopFollows.create(
      {
        userId: payload.user_id,
        shopId: payload.shop_id,
      },
      { transaction },
    );

    return {
      id: follow.id,
      user_id: follow.userId,
      shop_id: follow.shopId,
      followed_at: follow.followedAt,
    };
  }
}
