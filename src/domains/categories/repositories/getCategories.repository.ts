import type { Transaction } from "sequelize";
import { Categories } from "../../../Infrastructure/postgres-sequelize/models/Categories";
import type { GetCategoryRecord } from "../types/getCategories.type";

export class GetCategoriesRepository {
  async getOneCategory(
    categoryId: string,
    transaction?: Transaction,
  ): Promise<GetCategoryRecord | null> {
    const category = await Categories.findOne({
      where: {
        id: categoryId,
        deletedAt: null,
      },
      attributes: [
        "id",
        "name",
        "isPublic",
        "shopId",
        "createdAt",
        "updatedAt",
      ],
      transaction,
    });

    if (!category) {
      return null;
    }

    return {
      id: category.id,
      name: category.name,
      isPublic: category.isPublic,
      shopId: category.shopId,
      createdAt: category.createdAt,
      updatedAt: category.updatedAt,
    };
  }
}
