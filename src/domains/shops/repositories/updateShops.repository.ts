import type { Transaction, WhereOptions } from "sequelize";
import {
  Shops,
  type ShopsAttributes,
} from "../../../Infrastructure/postgres-sequelize/models/Shops";
import type { UpdateShop } from "../request-schemas/updateShops.schema";
import type { UpdateShopResult } from "../types/updateShop.type";

export class UpdateShopsRepository {
  async updateShop(
    shopId: string,
    updateShopPayload: UpdateShop,
    transaction: Transaction,
  ): Promise<UpdateShopResult | null> {
    const changes: Partial<ShopsAttributes> = {};

    if (updateShopPayload.display_name !== undefined) {
      changes.displayName = updateShopPayload.display_name;
    }

    if (updateShopPayload.description !== undefined) {
      changes.description = updateShopPayload.description;
    }

    if (updateShopPayload.status !== undefined) {
      changes.status = updateShopPayload.status;
    }

    if (updateShopPayload.is_closed !== undefined) {
      changes.isClosed = updateShopPayload.is_closed;
    }

    const where: WhereOptions<ShopsAttributes> = { id: shopId };

    const [affectedCount, updatedShops] = await Shops.update(changes, {
      where,
      transaction,
      returning: true,
    });

    if (affectedCount === 0 || !updatedShops[0]) {
      return null;
    }

    return this.toUpdateShopResult(updatedShops[0]);
  }

  private toUpdateShopResult(shop: Shops): UpdateShopResult {
    return {
      id: shop.id,
      display_name: shop.displayName,
      ...(shop.description !== null && shop.description !== undefined
        ? { description: shop.description }
        : {}),
      status: shop.status,
      is_closed: shop.isClosed,
      owner_id: shop.ownerId,
      created_at: shop.createdAt,
      updated_at: shop.updatedAt,
    };
  }
}
