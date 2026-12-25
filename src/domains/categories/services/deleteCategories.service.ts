import type { Transaction } from "sequelize";
import type { Sequelize } from "sequelize-typescript";
import type { GetPermissionService } from "../../../cross-cutting/authorization/service/getPermission.service";
import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";
import {
  ForbiddenError,
  UnauthorizedError,
} from "../../users/errors/user.errors";
import { ShopNotFoundError } from "../../shops/errors/shop.errors";
import { CategoryDeletionError } from "../errors/category.errors";
import type { DeleteCategoriesRepository } from "../repositories/deleteCategories.repository";
import type { GetCategoriesService } from "./getCategories.service";
import type { GetShopsService } from "../../shops/services/getShops.service";

export class DeleteCategoriesService {
  constructor(
    private readonly getPermissionService: GetPermissionService,
    private readonly getCategoriesService: GetCategoriesService,
    private readonly getShopsService: GetShopsService,
    private readonly deleteCategoriesRepository: DeleteCategoriesRepository,
    private readonly sequelize: Sequelize,
  ) {}

  async deleteCategory(
    userId: string,
    categoryId: string,
    transaction?: Transaction,
  ): Promise<boolean> {
    if (!userId) {
      throw new UnauthorizedError();
    }

    const category = await this.getCategoriesService.getOneCategory(
      categoryId,
      transaction,
    );

    if (category.is_public || !category.shop) {
      const authorized = await this.getPermissionService.getPermission(
        userId,
        "category.delete",
      );

      if (!authorized) {
        throw new ForbiddenError();
      }
    } else {
      const shops = await this.getShopsService.getShopsByIds(
        [category.shop.id],
        transaction,
      );
      const shop = shops.find(
        (candidate) =>
          candidate.id === category.shop?.id && !candidate.deletedAt,
      );

      if (!shop) {
        throw new ShopNotFoundError();
      }

      if (shop.ownerId !== userId) {
        throw new ForbiddenError();
      }
    }

    const ownsTransaction = !transaction;
    const activeTransaction =
      transaction ?? (await this.sequelize.transaction());
    let transactionCommitted = false;

    try {
      const deleted = await this.deleteCategoriesRepository.deleteCategory(
        categoryId,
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

      throw new CategoryDeletionError(error);
    }
  }
}
