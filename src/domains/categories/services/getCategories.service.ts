import type { Transaction } from "sequelize";
import type { GetPermissionService } from "../../../cross-cutting/authorization/service/getPermission.service";
import type { GetShopsService } from "../../shops/services/getShops.service";
import {
  ForbiddenError,
  UnauthorizedError,
} from "../../users/errors/user.errors";
import { CategoryNotFoundError } from "../errors/category.errors";
import type { GetCategoriesRepository } from "../repositories/getCategories.repository";
import type {
  CategoryShopSummary,
  CategoryWithShop,
} from "../response-schemas/getCategories.schema";
import type { GetCategoryRecord } from "../types/getCategories.type";

export class GetCategoriesService {
  constructor(
    private readonly getPermissionService: GetPermissionService,
    private readonly getShopsService: GetShopsService,
    private readonly getCategoriesRepository: GetCategoriesRepository,
  ) {}

  async getOneCategory(
    userId: string,
    categoryId: string,
    transaction?: Transaction,
  ): Promise<CategoryWithShop> {
    if (!userId) {
      throw new UnauthorizedError();
    }

    const category = await this.getCategoriesRepository.getOneCategory(
      categoryId,
      transaction,
    );

    if (!category) {
      throw new CategoryNotFoundError();
    }

    if (category.isPublic) {
      return this.toCategoryWithShop(category, null);
    }

    if (category.shopId === null) {
      const authorized = await this.getPermissionService.getPermission(
        userId,
        "category.read_one",
      );

      if (!authorized) {
        throw new ForbiddenError();
      }

      return this.toCategoryWithShop(category, null);
    }

    const shop = await this.getShopsService.getOneShop(
      userId,
      category.shopId,
    );

    if (shop.owner_id !== userId) {
      throw new ForbiddenError();
    }

    return this.toCategoryWithShop(category, {
      id: shop.id,
      display_name: shop.display_name,
    });
  }

  private toCategoryWithShop(
    category: GetCategoryRecord,
    shop: CategoryShopSummary | null,
  ): CategoryWithShop {
    return {
      id: category.id,
      name: category.name,
      is_public: category.isPublic,
      shop,
      created_at: category.createdAt,
      updated_at: category.updatedAt,
    };
  }
}
