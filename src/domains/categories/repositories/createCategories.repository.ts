import type { Transaction } from "sequelize";
import { Categories } from "../../../Infrastructure/postgres-sequelize/models/Categories";
import type {
  CategoryRecord,
  CreateCategoryRepositoryParams,
} from "../types/createCategories.type";

export class CreateCategoriesRepository {
  async createCategory(
    params: CreateCategoryRepositoryParams,
    transaction: Transaction,
  ): Promise<CategoryRecord> {
    const category = await Categories.create(
      {
        id: params.id,
        name: params.name,
        isPublic: params.isPublic,
        shopId: params.shopId,
        createdBy: params.createdBy,
        createdAt: params.createdAt,
        updatedAt: params.updatedAt,
      },
      { transaction },
    );

    return this.toRecord(category);
  }

  async getOneCategory(
    categoryId: string,
    transaction?: Transaction,
  ): Promise<CategoryRecord | null> {
    const category = await Categories.findByPk(categoryId, {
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

    return category ? this.toRecord(category) : null;
  }

  private toRecord(category: Categories): CategoryRecord {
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
