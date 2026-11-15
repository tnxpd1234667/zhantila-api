import type { Transaction } from "sequelize";
import { ShopFollows } from "../../../../Infrastructure/postgres-sequelize/models/ShopFollows";
import type { PaginationResponse } from "../../../../shared/types/pagination";
import type {
  GetShopFollowersParams,
  GetUserFollowingRepositoryParams,
  IsUserFollowingParams,
  ShopFollowerRecord,
  ShopFollowingRecord,
} from "../types/getShopFollows.type";

export class GetShopFollowsRepository {
  async getShopFollowers(
    payload: GetShopFollowersParams,
    transaction?: Transaction,
  ): Promise<PaginationResponse<ShopFollowerRecord>> {
    const { limit, page, order, shopId } = payload;

    const { rows, count } = await ShopFollows.findAndCountAll({
      where: { shopId },
      order: [["followedAt", order === "asc" ? "ASC" : "DESC"]],
      limit,
      offset: (page - 1) * limit,
      transaction,
    });

    return {
      data: rows.map((follow) => ({
        id: follow.id,
        user_id: follow.userId,
        followed_at: follow.followedAt,
      })),
      meta: {
        page,
        limit,
        total: count,
      },
    };
  }

  async getUserFollowing(
    payload: GetUserFollowingRepositoryParams,
    transaction?: Transaction,
  ): Promise<PaginationResponse<ShopFollowingRecord>> {
    const { limit, page, order, userId } = payload;

    const { rows, count } = await ShopFollows.findAndCountAll({
      where: { userId },
      order: [["followedAt", order === "asc" ? "ASC" : "DESC"]],
      limit,
      offset: (page - 1) * limit,
      transaction,
    });

    return {
      data: rows.map((follow) => ({
        id: follow.id,
        shop_id: follow.shopId,
        followed_at: follow.followedAt,
      })),
      meta: {
        page,
        limit,
        total: count,
      },
    };
  }

  async isUserFollowing(
    payload: IsUserFollowingParams,
    transaction?: Transaction,
  ): Promise<boolean> {
    const follow = await ShopFollows.findOne({
      where: { userId: payload.userId, shopId: payload.shopId },
      attributes: ["id"],
      transaction,
    });

    return !!follow;
  }
}
