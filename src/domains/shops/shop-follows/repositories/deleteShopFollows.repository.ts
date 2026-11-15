import type { Transaction } from "sequelize";
import { ShopFollows } from "../../../../Infrastructure/postgres-sequelize/models/ShopFollows";

export class DeleteShopFollowsRepository {
  async removeShopFollow(
    user_id: string,
    shop_id: string,
    transaction: Transaction,
  ): Promise<boolean> {
    const affectedCount = await ShopFollows.destroy({
      where: { userId: user_id, shopId: shop_id },
      transaction,
    });

    return affectedCount > 0;
  }
}
