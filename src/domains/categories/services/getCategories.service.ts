import type { Transaction } from "sequelize";
import { CategoryNotFoundError } from "../errors/category.errors";
import type { GetCategoriesRepository } from "../repositories/getCategories.repository";
import type { CategoryWithShop } from "../response-schemas/getCategories.schema";
import type { GetCategoryRecord } from "../types/getCategories.type";

export class GetCategoriesService {
  constructor(
    private readonly getCategoriesRepository: GetCategoriesRepository,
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
}
