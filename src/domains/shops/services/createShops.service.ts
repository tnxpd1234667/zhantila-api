import type { Transaction } from "sequelize";
import type { Sequelize } from "sequelize-typescript";
import type { GetPermissionService } from "../../../cross-cutting/authorization/service/getPermission.service";
import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";
import {
  ForbiddenError,
  UnauthorizedError,
} from "../../users/errors/user.errors";
import type { GetUsersService } from "../../users/services/getUsers.service";
import { ShopCreationError } from "../errors/shop.errors";
import type { CreateShopsRepository } from "../repositories/createShops.repository";
import type { CreateShop } from "../request-schemas/createShop.schema";
import type { CreateShopResult } from "../types/createShop.type";

export class CreateShopsService {
  constructor(
    private readonly createShopsRepository: CreateShopsRepository,
    private readonly getPermissionService: GetPermissionService,
    private readonly getUsersService: GetUsersService,
    private readonly sequelize: Sequelize,
  ) {}

  async createShop(
    userId: string,
    createShopPayload: CreateShop,
    transaction?: Transaction,
    isSelf = false,
  ): Promise<CreateShopResult> {
    if (!userId) {
      throw new UnauthorizedError();
    }

    if (!isSelf) {
      const authorized = await this.getPermissionService.getPermission(
        userId,
        "shop.create",
      );

      if (!authorized) {
        throw new ForbiddenError();
      }
    }

    if (isSelf && createShopPayload.owner_id !== userId) {
      throw new ForbiddenError(
        "You cannot create a shop for another user.",
      );
    }

    const ownsTransaction = !transaction;
    const activeTransaction =
      transaction ?? (await this.sequelize.transaction());
    let transactionCommitted = false;

    try {
      await this.getUsersService.getOneUser(
        userId,
        userId,
        false,
        true,
        activeTransaction,
      );

      const createdShop = await this.createShopsRepository.createShop(
        createShopPayload,
        activeTransaction,
      );

      if (!createdShop) {
        throw new ShopCreationError();
      }

      if (ownsTransaction) {
        await activeTransaction.commit();
        transactionCommitted = true;
      }

      return createdShop;
    } catch (error) {
      if (ownsTransaction && !transactionCommitted) {
        await activeTransaction.rollback();
      }

      if (error instanceof ApplicationError) {
        throw error;
      }

      throw new ShopCreationError(error);
    }
  }
}
