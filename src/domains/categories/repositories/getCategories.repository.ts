import type { Transaction } from "sequelize";
import { Categories } from "../../../Infrastructure/postgres-sequelize/models/Categories";
import { Shops } from "../../../Infrastructure/postgres-sequelize/models/Shops";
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
