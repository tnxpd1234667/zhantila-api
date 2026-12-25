import type { Transaction } from "sequelize";
import type { Sequelize } from "sequelize-typescript";
import type { GetPermissionService } from "../../../cross-cutting/authorization/service/getPermission.service";
import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";
import { ForbiddenError } from "../../users/errors/user.errors";
import { ShopNotFoundError } from "../../shops/errors/shop.errors";
import type { GetShopsService } from "../../shops/services/getShops.service";
import { CategoryNotFoundError, CategoryUpdateError } from "../errors/category.errors";
import type { UpdateCategory } from "../request-schemas/updateCategories.schema";
import type { CreateCategoryData } from "../response-schemas/createCategories.schema";
import type { CategoryRecord } from "../types/createCategories.type";
import type { UpdateCategoriesRepository } from "../repositories/updateCategories.repository";
import type { GetCategoriesService } from "./getCategories.service";

export class UpdateCategoriesService {
  constructor(
    private readonly getPermissionService: GetPermissionService,
    private readonly getCategoriesService: GetCategoriesService,
    private readonly getShopsService: GetShopsService,
    private readonly updateCategoriesRepository: UpdateCategoriesRepository,
    private readonly sequelize: Sequelize,
  ) {}

  async updateCategory(
    userId: string,
    categoryId: string,
    payload: UpdateCategory,
    transaction?: Transaction,
  ): Promise<CreateCategoryData> {
    const cleaned = this.removeUndefined(payload);
    const isPublicSupplied = payload.is_public !== undefined;

    if (isPublicSupplied) {
      return this.updateWithSuppliedVisibility(userId, categoryId, cleaned, transaction);
    }

    return this.updateWithOmittedVisibility(userId, categoryId, cleaned, transaction);
  }

  private async updateWithSuppliedVisibility(
    userId: string,
    categoryId: string,
    payload: UpdateCategory,
    transaction?: Transaction,
  ): Promise<CreateCategoryData> {
    const authorized = await this.getPermissionService.getPermission(userId, "category.update");
    if (!authorized) {
      throw new ForbiddenError();
    }

    const ownsTransaction = !transaction;
    const activeTransaction = transaction ?? (await this.sequelize.transaction());
    let transactionCommitted = false;

    try {
      const existing = await this.getCategoriesService.getOneCategory(categoryId, activeTransaction);

      if (payload.is_public === true && existing.shop !== null) {
        throw new ForbiddenError();
      }

      const updated = await this.updateCategoriesRepository.updateCategory(
        categoryId,
        {
          ...(payload.name !== undefined ? { name: payload.name } : {}),
          ...(payload.is_public !== undefined ? { isPublic: payload.is_public } : {}),
        },
        activeTransaction,
      );

      if (!updated) {
        throw new CategoryNotFoundError();
      }

      if (ownsTransaction) {
        await activeTransaction.commit();
        transactionCommitted = true;
      }

      return this.toResponse(updated);
    } catch (error) {
      if (ownsTransaction && !transactionCommitted) {
        await activeTransaction.rollback();
      }
      if (error instanceof ApplicationError) {
        throw error;
      }
      throw new CategoryUpdateError(error);
    }
  }

  private async updateWithOmittedVisibility(
    userId: string,
    categoryId: string,
    payload: UpdateCategory,
    transaction?: Transaction,
  ): Promise<CreateCategoryData> {
    // Retrieve first (workflow requires). Pass external tx if supplied; otherwise undefined.
    // If no external tx, we cannot pass an owned tx yet because auth/ownership checks must happen first.
    const existing = await this.getCategoriesService.getOneCategory(categoryId, transaction);

    if (existing.is_public) {
      const authorized = await this.getPermissionService.getPermission(userId, "category.update");
      if (!authorized) {
        throw new ForbiddenError();
      }
    } else {
      const shopId = existing.shop?.id;
      if (!shopId) {
        throw new ForbiddenError();
      }
      // ownership check before creating tx; pass external tx if present
      const shops = await this.getShopsService.getShopsByIds([shopId], transaction);
      const shop = shops.find((s) => s.id === shopId && !s.deletedAt);
      if (!shop) {
        throw new ShopNotFoundError();
      }
      if (shop.ownerId !== userId) {
        throw new ForbiddenError();
      }
    }

    const ownsTransaction = !transaction;
    const activeTransaction = transaction ?? (await this.sequelize.transaction());
    let transactionCommitted = false;

    try {
      const updated = await this.updateCategoriesRepository.updateCategory(
        categoryId,
        {
          ...(payload.name !== undefined ? { name: payload.name } : {}),
          ...(payload.is_public !== undefined ? { isPublic: payload.is_public } : {}),
        },
        activeTransaction,
      );

      if (!updated) {
        throw new CategoryNotFoundError();
      }

      if (ownsTransaction) {
        await activeTransaction.commit();
        transactionCommitted = true;
      }

      return this.toResponse(updated);
    } catch (error) {
      if (ownsTransaction && !transactionCommitted) {
        await activeTransaction.rollback();
      }
      if (error instanceof ApplicationError) {
        throw error;
      }
      throw new CategoryUpdateError(error);
    }
  }

  private removeUndefined<T extends object>(obj: T): T {
    const cleaned = {} as T;
    for (const [key, value] of Object.entries(obj)) {
      if (value !== undefined) {
        (cleaned as Record<string, unknown>)[key] = value;
      }
    }
    return cleaned;
  }

  private toResponse(category: CategoryRecord): CreateCategoryData {
    return {
      id: category.id,
      name: category.name,
      is_public: category.isPublic,
      shop_id: category.shopId,
      created_at: category.createdAt,
      updated_at: category.updatedAt,
    };
  }
}
