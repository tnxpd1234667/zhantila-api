import type { Transaction } from "sequelize";
import { Shops } from "../../../Infrastructure/postgres-sequelize/models/Shops";
import type { CreateShop } from "../request-schemas/createShop.schema";
import type { CreateShopResult } from "../types/createShop.type";

export class CreateShopsRepository {
  async createShop(
    createShopPayload: CreateShop,
    transaction: Transaction,
  ): Promise<CreateShopResult> {
    return Shops.create(
      {
        displayName: createShopPayload.display_name,
        description: createShopPayload.description ?? null,
        status: createShopPayload.status,
        isClosed: createShopPayload.is_closed,
        ownerId: createShopPayload.owner_id,
      },
      { transaction },
    );
  }
}
