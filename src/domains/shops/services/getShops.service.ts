import type { Transaction } from "sequelize";
import type { GetPermissionService } from "../../../cross-cutting/authorization/service/getPermission.service";
import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";
import type { Shops } from "../../../Infrastructure/postgres-sequelize/models/Shops";
import { ForbiddenError } from "../../users/errors/user.errors";
import type { GetUsersService } from "../../users/services/getUsers.service";
import {
  ShopNotFoundError,
  ShopReadError,
} from "../errors/shop.errors";
import type { GetShopsRepository } from "../repositories/getShops.repository";
import type {
  GetAllShopsResponse,
  GetOneShopResponse,
} from "../response-schemas/getShops.schema";
import type { GetAllShopsParams } from "../types/getShops.type";

export class GetShopsService {
  constructor(
    private readonly getShopsRepository: GetShopsRepository,
    private readonly getPermissionService: GetPermissionService,
    private readonly getUsersService: GetUsersService,
  ) {}

  async getOneShop(
    userId: string,
    shopId: string,
    getDeletedShops = false,
    transaction?: Transaction,
  ): Promise<GetOneShopResponse> {
    await this.getUsersService.getOneUser(
      userId,
      userId,
      false,
      true,
      transaction,
    );

    let shop: GetOneShopResponse | null;

    try {
      shop = await this.getShopsRepository.getOneShop(
        shopId,
        getDeletedShops,
        transaction,
      );
    } catch (error) {
      if (error instanceof ApplicationError) {
        throw error;
      }

      throw new ShopReadError(error);
    }

    if (!shop) {
      throw new ShopNotFoundError();
    }

    const isSelf = userId === shop.owner_id;
    const permissionName = isSelf ? "shop.read_self" : "shop.read_one";
    const authorized = await this.getPermissionService.getPermission(
      userId,
      permissionName,
    );

    if (!authorized) {
      throw new ForbiddenError();
    }

    return shop;
  }

  async getAllShops(
    params: GetAllShopsParams,
    transaction?: Transaction,
  ): Promise<GetAllShopsResponse> {
    try {
      return await this.getShopsRepository.getAllShops(params, transaction);
    } catch (error) {
      if (error instanceof ApplicationError) {
        throw error;
      }

      throw new ShopReadError(error);
    }
  }

  async getShopsByIds(
    shopIds: string[],
    transaction?: Transaction,
  ): Promise<Shops[]> {
    try {
      return await this.getShopsRepository.getShopsByIds(
        shopIds,
        transaction,
      );
    } catch (error) {
      if (error instanceof ApplicationError) {
        throw error;
      }

      throw new ShopReadError(error);
    }
  }
}
