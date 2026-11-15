import type { Transaction } from "sequelize";
import { Shops } from "../../../Infrastructure/postgres-sequelize/models/Shops";

export class DeleteShopsRepository {
  async deleteShop(
    shopId: string,
    transaction: Transaction,
  ): Promise<boolean> {
    const [affectedCount] = await Shops.update(
      { deletedAt: new Date() },
      {
        where: { id: shopId },
        transaction,
      },
    );

    return affectedCount > 0;
  }
}
