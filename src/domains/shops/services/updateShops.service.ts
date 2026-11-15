import type { Transaction } from "sequelize";
import type { Sequelize } from "sequelize-typescript";
import type { GetPermissionService } from "../../../cross-cutting/authorization/service/getPermission.service";
import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";
import {
  ForbiddenError,
  UnauthorizedError,
} from "../../users/errors/user.errors";
import {
  ShopNotFoundError,
  ShopUpdateError,
} from "../errors/shop.errors";
import type { UpdateShopsRepository } from "../repositories/updateShops.repository";
import type { UpdateShop } from "../request-schemas/updateShops.schema";
import type { GetShopsService } from "./getShops.service";
import type { UpdateShopResult } from "../types/updateShop.type";

export class UpdateShopsService {
  constructor(
    private readonly getPermissionService: GetPermissionService,
    private readonly getShopsService: GetShopsService,
    private readonly updateShopsRepository: UpdateShopsRepository,
    private readonly sequelize: Sequelize,
  ) {}

  async updateShop(
    userId: string,
    shopId: string,
    updatePayload: UpdateShop,
    transaction?: Transaction,
  ): Promise<UpdateShopResult> {
    if (!userId) {
      throw new UnauthorizedError();
    }

    const shop = await this.getShopsService.getOneShop(userId, shopId);

    const updatesStatus = updatePayload.status !== undefined;
    const updatesOtherAttributes =
      updatePayload.display_name !== undefined ||
      updatePayload.description !== undefined ||
      updatePayload.is_closed !== undefined;

    if (updatesStatus) {
      const authorized = await this.getPermissionService.getPermission(
        userId,
        "shop.status_change",
      );

      if (!authorized) {
        throw new ForbiddenError();
      }
    }

    if (updatesOtherAttributes) {
      if (shop.owner_id !== userId) {
        throw new ForbiddenError();
      }

      const authorized = await this.getPermissionService.getPermission(
        userId,
        "shop.update_self",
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
      const updatedShop = await this.updateShopsRepository.updateShop(
        shopId,
        updatePayload,
        activeTransaction,
      );

      if (!updatedShop) {
        throw new ShopNotFoundError();
      }

      if (ownsTransaction) {
        await activeTransaction.commit();
        transactionCommitted = true;
      }

      return updatedShop;
    } catch (error) {
      if (ownsTransaction && !transactionCommitted) {
        await activeTransaction.rollback();
      }

      if (error instanceof ApplicationError) {
        throw error;
      }

      throw new ShopUpdateError(error);
    }
  }
}
