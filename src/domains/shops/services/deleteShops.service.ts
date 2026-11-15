import type { Transaction } from "sequelize";
import type { Sequelize } from "sequelize-typescript";
import type { GetPermissionService } from "../../../cross-cutting/authorization/service/getPermission.service";
import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";
import {
  ForbiddenError,
  UnauthorizedError,
} from "../../users/errors/user.errors";
import { ShopDeletionError } from "../errors/shop.errors";
import type { DeleteShopsRepository } from "../repositories/deleteShops.repository";
import type { GetShopsService } from "./getShops.service";

export class DeleteShopsService {
  constructor(
    private readonly getPermissionService: GetPermissionService,
    private readonly getShopsService: GetShopsService,
    private readonly deleteShopsRepository: DeleteShopsRepository,
    private readonly sequelize: Sequelize,
  ) {}

  async deleteShop(
    userId: string,
    shopId: string,
    transaction?: Transaction,
  ): Promise<boolean> {
    if (!userId) {
      throw new UnauthorizedError();
    }

    const shop = await this.getShopsService.getOneShop(userId, shopId);

    if (shop.owner_id !== userId) {
      throw new ForbiddenError();
    }

    const authorized = await this.getPermissionService.getPermission(
      userId,
      "shop.delete_self",
    );

    if (!authorized) {
      throw new ForbiddenError();
    }

    const ownsTransaction = !transaction;
    const activeTransaction =
      transaction ?? (await this.sequelize.transaction());
    let transactionCommitted = false;

    try {
      const deleted = await this.deleteShopsRepository.deleteShop(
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

      throw new ShopDeletionError(error);
    }
  }
}
