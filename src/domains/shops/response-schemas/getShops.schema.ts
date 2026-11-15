import type { ShopStatus } from "../../../Infrastructure/postgres-sequelize/models/Shops";

export interface GetOneShopResponse {
  id: string;
  display_name: string;
  description?: string;
  status: ShopStatus;
  is_closed: boolean;
  owner_id: string;
  created_at: Date;
  updated_at: Date;
}

export type GetAllShopsResponse = GetOneShopResponse[];
