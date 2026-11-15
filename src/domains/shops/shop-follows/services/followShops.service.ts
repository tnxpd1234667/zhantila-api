import { UniqueConstraintError, type Transaction } from "sequelize";
import type { Sequelize } from "sequelize-typescript";
import { ApplicationError } from "../../../../cross-cutting/error_handling/application-error";
import { UnauthorizedError } from "../../../users/errors/user.errors";
import {
  ShopAlreadyFollowedError,
  ShopFollowCreationError,
} from "../errors/shopFollow.errors";
import type { FollowShopsRepository } from "../repositories/followShops.repository";
import type { FollowShopResponse } from "../response-schemas/followShops.schema";

export class FollowShopsService {
  constructor(
    private readonly followShopsRepository: FollowShopsRepository,
    private readonly sequelize: Sequelize,
  ) {}

  async followShop(
    userId: string,
    shopId: string,
    transaction?: Transaction,
  ): Promise<FollowShopResponse> {
    if (!userId) {
      throw new UnauthorizedError();
    }

    const ownsTransaction = !transaction;
    const activeTransaction =
      transaction ?? (await this.sequelize.transaction());
    let transactionCommitted = false;

    try {
      const follow = await this.followShopsRepository.followShop(
        { user_id: userId, shop_id: shopId },
        activeTransaction,
      );

      if (ownsTransaction) {
        await activeTransaction.commit();
        transactionCommitted = true;
      }

      return follow;
    } catch (error) {
      if (ownsTransaction && !transactionCommitted) {
        await activeTransaction.rollback();
      }

      if (error instanceof ApplicationError) {
        throw error;
      }

      if (error instanceof UniqueConstraintError) {
        throw new ShopAlreadyFollowedError();
      }

      throw new ShopFollowCreationError(error);
    }
  }
}
