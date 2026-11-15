import type { Transaction } from "sequelize";
import type { Sequelize } from "sequelize-typescript";
import type { GetPermissionService } from "../../../../cross-cutting/authorization/service/getPermission.service";
import { ApplicationError } from "../../../../cross-cutting/error_handling/application-error";
import {
  ForbiddenError,
  UnauthorizedError,
} from "../../../users/errors/user.errors";
import { ShopFollowDeletionError } from "../errors/shopFollow.errors";
import type { DeleteShopFollowsRepository } from "../repositories/deleteShopFollows.repository";
import type { GetShopFollowingsService } from "./getShopFollowings.service";

export class DeleteShopFollowsService {
  constructor(
    private readonly getPermissionService: GetPermissionService,
    private readonly getShopFollowsService: GetShopFollowingsService,
    private readonly deleteShopFollowsRepository: DeleteShopFollowsRepository,
    private readonly sequelize: Sequelize,
  ) {}

  async removeShopFollow(
    userId: string,
    shopId: string,
    transaction?: Transaction,
  ): Promise<boolean> {
    if (!userId) {
      throw new UnauthorizedError();
    }

    const isSelf = await this.getShopFollowsService.isUserFollowing(
      userId,
      shopId,
    );

    if (!isSelf) throw new ForbiddenError();

    if (isSelf) {
      const authorized = await this.getPermissionService.getPermission(
        userId,
        "shop.delete_self",
      );

      if (!authorized) {
        throw new ForbiddenError();
      }
    }

    const ownsTransaction = !transaction;
    const activeTransaction =
      transaction ?? (await this.sequelize.transaction());
    let transactionCommitted = false;

    try {
      const deleted = await this.deleteShopFollowsRepository.removeShopFollow(
        userId,
        shopId,
        activeTransaction,
      );

      if (ownsTransaction) {
        await activeTransaction.commit();
        transactionCommitted = true;
      }

      return deleted;
    } catch (error) {
      if (ownsTransaction && !transactionCommitted) {
        await activeTransaction.rollback();
      }

      if (error instanceof ApplicationError) {
        throw error;
      }

      throw new ShopFollowDeletionError(error);
    }
  }
}
