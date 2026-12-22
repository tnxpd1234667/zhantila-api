import { randomUUID } from "node:crypto";
import type { Transaction } from "sequelize";
import type { Sequelize } from "sequelize-typescript";
import type { GetPermissionService } from "../../../cross-cutting/authorization/service/getPermission.service";
import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";
import type { GetShopsService } from "../../shops/services/getShops.service";
import {
  ForbiddenError,
  UnauthorizedError,
} from "../../users/errors/user.errors";
import {
  CategoryCreationError,
  InvalidCategoryVisibilityError,
} from "../errors/category.errors";
import type { CreateCategoriesRepository } from "../repositories/createCategories.repository";
import type { CreateCategory } from "../request-schemas/createCategories.schema";
import type { CreateCategoryData } from "../response-schemas/createCategories.schema";
import type { CategoryRecord } from "../types/createCategories.type";

export class CreateCategoriesService {
  constructor(
    private readonly getPermissionService: GetPermissionService,
    private readonly getShopsService: GetShopsService,
    private readonly createCategoriesRepository: CreateCategoriesRepository,
    private readonly sequelize: Sequelize,
  ) {}

  async createCategory(
    userId: string,
    payload: CreateCategory,
    transaction?: Transaction,
  ): Promise<CreateCategoryData> {
    if (!userId) {
      throw new UnauthorizedError();
    }

    const isPublic = payload.is_public ?? false;

    if (payload.shop_id !== undefined) {
      if (isPublic) {
        throw new InvalidCategoryVisibilityError();
      }

      const shop = await this.getShopsService.getOneShop(
        userId,
        payload.shop_id,
      );

      if (shop.owner_id !== userId) {
        throw new ForbiddenError();
      }
    } else if (isPublic) {
      const authorized = await this.getPermissionService.getPermission(
        userId,
        "category.create",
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
      const now = new Date();
      const categoryId = randomUUID();

      await this.createCategoriesRepository.createCategory(
        {
          id: categoryId,
          name: payload.name,
          isPublic,
          shopId:
            payload.shop_id ?? null,
          createdBy: userId,
          createdAt: now,
          updatedAt: now,
        },
        activeTransaction,
      );

      const createdCategory =
        await this.createCategoriesRepository.getOneCategory(
          categoryId,
          activeTransaction,
        );

      if (!createdCategory) {
        throw new CategoryCreationError(
          new Error("The created category could not be retrieved."),
        );
      }

      if (ownsTransaction) {
        await activeTransaction.commit();
        transactionCommitted = true;
      }

      return this.toCreateCategoryData(createdCategory);
    } catch (error) {
      if (ownsTransaction && !transactionCommitted) {
        await activeTransaction.rollback();
      }

      if (error instanceof ApplicationError) {
        throw error;
      }

      throw new CategoryCreationError(error);
    }
  }

  private toCreateCategoryData(category: CategoryRecord): CreateCategoryData {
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
