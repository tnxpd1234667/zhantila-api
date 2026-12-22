import type { PaginationMeta } from "../../../shared/types/pagination";

export interface CategoryShopSummary {
  id: string;
  display_name: string;
}

export interface CategoryWithShop {
  id: string;
  name: string;
  is_public: boolean;
  shop: CategoryShopSummary | null;
  created_at: Date;
  updated_at: Date;
}

export interface GetOneCategoryResponse {
  success: true;
  message: "category selected successfully";
  data: CategoryWithShop;
}

export interface GetAllCategoriesResponse {
  success: true;
  message: "categories selected successfully";
  data: CategoryWithShop[];
  meta: PaginationMeta;
}
