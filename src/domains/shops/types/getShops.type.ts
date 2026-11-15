import type { ShopStatus } from "../../../Infrastructure/postgres-sequelize/models/Shops";

export interface GetAllShopsParams {
  limit: number;
  page: number;
  order: "asc" | "desc";
  ownerId?: string;
  status?: ShopStatus;
  isClosed?: boolean;
}
