import type { Transaction } from "sequelize";
import type { GetPermissionService } from "../../../cross-cutting/authorization/service/getPermission.service";
import { ForbiddenError } from "../../users/errors/user.errors";
import { ShopNotFoundError } from "../../shops/errors/shop.errors";
import type { GetShopsService } from "../../shops/services/getShops.service";
import { CategoryNotFoundError } from "../errors/category.errors";
import type { GetCategoriesRepository } from "../repositories/getCategories.repository";
import type { GetAllCategories } from "../request-schemas/getCategories.schema";
import type { CategoryWithShop } from "../response-schemas/getCategories.schema";
import type {
  GetAllCategoriesRepositoryParams,
  GetCategoryRecord,
} from "../types/getCategories.type";
import type { PaginationResponse } from "../../../shared/types/pagination";

export class GetCategoriesService {
  constructor(
    private readonly getCategoriesRepository: GetCategoriesRepository,
    private readonly getPermissionService: GetPermissionService,
    private readonly getShopsService: GetShopsService,
  ) {}

  async getOneCategory(
    categoryId: string,
    transaction?: Transaction,
  ): Promise<CategoryWithShop> {
    const category = await this.getCategoriesRepository.getOneCategory(
      categoryId,
      transaction,
    );

    if (!category) {
      throw new CategoryNotFoundError();
    }

    return this.toCategoryWithShop(category);
  }

  async getAllCategories(
    payload: GetAllCategories,
    userId?: string,
    transaction?: Transaction,
  ): Promise<PaginationResponse<CategoryWithShop>> {
    const cleaned = this.removeUndefined(payload);

    if (cleaned.shop_id) {
      const shops = await this.getShopsService.getShopsByIds(
        [cleaned.shop_id],
        transaction,
      );
      const shop = shops.find(
        (candidate) => candidate.id === cleaned.shop_id && !candidate.deletedAt,
      );
      if (!shop) {
        throw new ShopNotFoundError();
      }

      const params: GetAllCategoriesRepositoryParams = {
        page: cleaned.page,
        limit: cleaned.limit,
        sort: cleaned.sort,
        order: cleaned.order,
        isPublic: false,
        shopId: cleaned.shop_id,
        ...(cleaned.search !== undefined ? { search: cleaned.search } : {}),
      };

      const result = await this.getCategoriesRepository.getAllCategories(
        params,
        transaction,
      );

      return {
        data: result.data.map((category) =>
          this.toCategoryWithShopWithShop(category, {
            id: shop.id,
            display_name: shop.displayName,
          }),
        ),
        meta: result.meta,
      };
    }

    if (cleaned.is_public === true) {
      const params: GetAllCategoriesRepositoryParams = {
        page: cleaned.page,
        limit: cleaned.limit,
        sort: cleaned.sort,
        order: cleaned.order,
        isPublic: true,
        shopId: null,
        ...(cleaned.search !== undefined ? { search: cleaned.search } : {}),
      };

      const result = await this.getCategoriesRepository.getAllCategories(
        params,
        transaction,
      );

      return {
        data: result.data.map((category) => this.toCategoryWithShop(category)),
        meta: result.meta,
      };
    }

    const authorized = await this.getPermissionService.getPermission(
      userId ?? "",
      "category.read_all",
    );

    if (!authorized) {
      throw new ForbiddenError();
    }

    const params: GetAllCategoriesRepositoryParams = {
      page: cleaned.page,
      limit: cleaned.limit,
      sort: cleaned.sort,
      order: cleaned.order,
      isPublic: false,
      shopId: null,
      ...(cleaned.search !== undefined ? { search: cleaned.search } : {}),
    };

    const result = await this.getCategoriesRepository.getAllCategories(
      params,
      transaction,
    );

    return {
      data: result.data.map((category) => this.toCategoryWithShop(category)),
      meta: result.meta,
    };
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

  private toCategoryWithShop(category: GetCategoryRecord): CategoryWithShop {
    return {
      id: category.id,
      name: category.name,
      is_public: category.isPublic,
      shop: category.shop
        ? {
            id: category.shop.id,
            display_name: category.shop.displayName,
          }
        : null,
      created_at: category.createdAt,
      updated_at: category.updatedAt,
    };
  }

  private toCategoryWithShopWithShop(
    category: GetCategoryRecord,
    shop: { id: string; display_name: string },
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
