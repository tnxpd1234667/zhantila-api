import type { Transaction } from "sequelize";
import { Categories } from "../../../Infrastructure/postgres-sequelize/models/Categories";

export class DeleteCategoriesRepository {
  async deleteCategory(
    categoryId: string,
    transaction: Transaction,
  ): Promise<boolean> {
    const [affectedCount] = await Categories.update(
      { deletedAt: new Date() },
      {
        where: { id: categoryId, deletedAt: null },
        transaction,
      },
    );

    return affectedCount > 0;
  }
}
