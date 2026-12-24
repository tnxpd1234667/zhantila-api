export interface GetCategoryShopRecord {
  id: string;
  displayName: string;
}

export interface GetCategoryRecord {
  id: string;
  name: string;
  isPublic: boolean;
  shopId: string | null;
  shop: GetCategoryShopRecord | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface GetAllCategoriesRepositoryParams {
  page: number;
  limit: number;
  sort: "created_at";
  order: "asc" | "desc";
  isPublic: boolean;
  shopId: string | null;
  search?: string;
}

export interface GetAllCategoriesRepositoryResult {
  data: GetCategoryRecord[];
  meta: {
    page: number;
    limit: number;
    total: number;
  };
}
