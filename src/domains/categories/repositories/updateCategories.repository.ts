import type { Transaction, WhereOptions } from "sequelize";
import { Categories } from "../../../Infrastructure/postgres-sequelize/models/Categories";
import type { CategoryRecord } from "../types/createCategories.type";
import type { UpdateCategoryRepositoryParams } from "../types/updateCategories.type";

export class UpdateCategoriesRepository {
  async updateCategory(
    categoryId: string,
    payload: UpdateCategoryRepositoryParams,
    transaction?: Transaction,
  ): Promise<CategoryRecord | null> {
    const changes: Partial<{
      name: string;
      isPublic: boolean;
    }> = {};

    if (payload.name !== undefined) {
      changes.name = payload.name;
    }

    if (payload.isPublic !== undefined) {
      changes.isPublic = payload.isPublic;
    }

    const where: WhereOptions = { id: categoryId, deletedAt: null };

    const [affectedCount, updatedRows] = await Categories.update(changes, {
      where,
      transaction,
      returning: true,
    });

    if (affectedCount === 0 || !updatedRows[0]) {
      return null;
    }

    const category = updatedRows[0];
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
