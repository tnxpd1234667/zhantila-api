import { Op, type Transaction, type WhereOptions } from "sequelize";
import { Categories } from "../../../Infrastructure/postgres-sequelize/models/Categories";
import { Shops } from "../../../Infrastructure/postgres-sequelize/models/Shops";
import type {
  GetAllCategoriesRepositoryParams,
  GetAllCategoriesRepositoryResult,
  GetCategoryRecord,
} from "../types/getCategories.type";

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
      include: [
        {
          model: Shops,
          as: "shop",
          attributes: ["id", "displayName"],
          required: false,
        },
      ],
      transaction,
    });

    if (!category) {
      return null;
    }

    return this.toRecord(category);
  }

  async getAllCategories(
    params: GetAllCategoriesRepositoryParams,
    transaction?: Transaction,
  ): Promise<GetAllCategoriesRepositoryResult> {
    const where: WhereOptions = {
      isPublic: params.isPublic,
      shopId: params.shopId,
      deletedAt: null,
    };

    if (params.search) {
      where.name = { [Op.iLike]: `%${params.search}%` };
    }

    const { rows, count } = await Categories.findAndCountAll({
      where,
      attributes: ["id", "name", "isPublic", "shopId", "createdAt", "updatedAt"],
      order: [["createdAt", params.order === "asc" ? "ASC" : "DESC"]],
      limit: params.limit,
      offset: (params.page - 1) * params.limit,
      transaction,
    });

    return {
      data: rows.map((category) => this.toRecord(category)),
      meta: {
        page: params.page,
        limit: params.limit,
        total: count,
      },
    };
  }

  private toRecord(category: Categories): GetCategoryRecord {
    const shop = category.shop;
    return {
      id: category.id,
      name: category.name,
      isPublic: category.isPublic,
      shopId: category.shopId,
      shop: shop
        ? {
            id: shop.id,
            displayName: shop.displayName,
          }
        : null,
      createdAt: category.createdAt,
      updatedAt: category.updatedAt,
    };
  }
}
