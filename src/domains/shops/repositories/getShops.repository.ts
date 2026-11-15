import { Op, type Transaction, type WhereOptions } from "sequelize";
import {
  Shops,
  type ShopsAttributes,
} from "../../../Infrastructure/postgres-sequelize/models/Shops";
import type {
  GetAllShopsResponse,
  GetOneShopResponse,
} from "../response-schemas/getShops.schema";
import type { GetAllShopsParams } from "../types/getShops.type";

export class GetShopsRepository {
  async getOneShop(
    shopId: string,
    getDeletedShops = false,
    transaction?: Transaction,
  ): Promise<GetOneShopResponse | null> {
    const where: WhereOptions<ShopsAttributes> = { id: shopId };

    if (!getDeletedShops) {
      where.deletedAt = null;
    }

    const shop = await Shops.findOne({
      where,
      transaction,
    });

    return shop ? this.toShopResponse(shop) : null;
  }

  async getAllShops(
    params: GetAllShopsParams,
    transaction?: Transaction,
  ): Promise<GetAllShopsResponse> {
    const { limit, page, order, ownerId, status, isClosed } = params;

    const where: WhereOptions<ShopsAttributes> = {
      deletedAt: null,
      ...(ownerId !== undefined ? { ownerId } : {}),
      ...(status !== undefined ? { status } : {}),
      ...(isClosed !== undefined ? { isClosed } : {}),
    };

    const shops = await Shops.findAll({
      where,
      order: [["createdAt", order === "asc" ? "ASC" : "DESC"]],
      limit,
      offset: (page - 1) * limit,
      transaction,
    });

    return shops.map((shop) => this.toShopResponse(shop));
  }

  async getShopsByIds(
    shopIds: string[],
    transaction?: Transaction,
  ): Promise<Shops[]> {
    if (shopIds.length === 0) {
      return [];
    }

    return Shops.findAll({
      where: { id: { [Op.in]: shopIds } },
      transaction,
    });
  }

  private toShopResponse(shop: Shops): GetOneShopResponse {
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
