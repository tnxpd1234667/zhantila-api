import type { Transaction } from "sequelize";
import type { GetPermissionService } from "../../../../cross-cutting/authorization/service/getPermission.service";
import { ApplicationError } from "../../../../cross-cutting/error_handling/application-error";
import type { PaginationResponse } from "../../../../shared/types/pagination";
import { ForbiddenError } from "../../../users/errors/user.errors";
import type { GetUsersService } from "../../../users/services/getUsers.service";
import { ShopFollowReadError } from "../errors/shopFollow.errors";
import type { GetShopFollowsRepository } from "../repositories/getShopFollows.repository";
import type {
  GetShopFollowersResponse,
  GetUserFollowingResponse,
} from "../response-schemas/getShopFollows.schema";
import type {
  GetShopFollowersParams,
  GetUserFollowingParams,
} from "../types/getShopFollows.type";
import type { GetShopsService } from "../../services/getShops.service";

export class GetShopFollowingsService {
  constructor(
    private readonly getShopsService: GetShopsService,
    private readonly getUsersService: GetUsersService,
    private readonly getPermissionService: GetPermissionService,
    private readonly getShopFollowsRepository: GetShopFollowsRepository,
  ) {}

  async getShopFollowers(
    userId: string,
    payload: GetShopFollowersParams,
    transaction?: Transaction,
  ): Promise<PaginationResponse<GetShopFollowersResponse>> {
    const shop = await this.getShopsService.getOneShop(
      userId,
      payload.shopId,
      false,
      transaction,
    );

    if (shop.owner_id !== userId) {
      throw new ForbiddenError();
    }

    const authorized = await this.getPermissionService.getPermission(
      userId,
      "shop.read_self",
    );

    if (!authorized) {
      throw new ForbiddenError();
    }

    let followers;
    try {
      followers = await this.getShopFollowsRepository.getShopFollowers(
        payload,
        transaction,
      );
    } catch (error) {
      if (error instanceof ApplicationError) {
        throw error;
      }

      throw new ShopFollowReadError(error);
    }

    const userIds = followers.data.map((follow) => follow.user_id);
    const profiles = userIds.length
      ? await this.getUsersService.getPublicProfilesByIds(
          userIds,
          transaction,
        )
      : [];
    const profilesById = new Map(
      profiles.map((profile) => [profile.id, profile]),
    );

    return {
      data: followers.data
        .filter((follow) => profilesById.has(follow.user_id))
        .map((follow) => ({
          id: follow.id,
          user: {
            id: follow.user_id,
            display_name: profilesById.get(follow.user_id)!.display_name,
          },
          followed_at: follow.followed_at,
        })),
      meta: followers.meta,
    };
  }

  async getUserFollowing(
    userId: string,
    payload: GetUserFollowingParams,
    transaction?: Transaction,
  ): Promise<PaginationResponse<GetUserFollowingResponse>> {
    let following;
    try {
      following = await this.getShopFollowsRepository.getUserFollowing(
        { ...payload, userId },
        transaction,
      );
    } catch (error) {
      if (error instanceof ApplicationError) {
        throw error;
      }

      throw new ShopFollowReadError(error);
    }

    const shopIds = following.data.map((follow) => follow.shop_id);
    const shops = shopIds.length
      ? await this.getShopsService.getShopsByIds(shopIds, transaction)
      : [];
    const shopsById = new Map(shops.map((shop) => [shop.id, shop]));

    return {
      data: following.data
        .filter((follow) => shopsById.has(follow.shop_id))
        .map((follow) => ({
          id: follow.id,
          shop: {
            id: follow.shop_id,
            display_name: shopsById.get(follow.shop_id)!.displayName,
          },
          followed_at: follow.followed_at,
        })),
      meta: following.meta,
    };
  }

  async isUserFollowing(
    userId: string,
    shopId: string,
    transaction?: Transaction,
  ): Promise<boolean> {
    try {
      return await this.getShopFollowsRepository.isUserFollowing(
        { userId, shopId },
        transaction,
      );
    } catch (error) {
      if (error instanceof ApplicationError) {
        throw error;
      }

      throw new ShopFollowReadError(error);
    }
  }
}
