export interface CreateCategoryRepositoryParams {
  id: string;
  name: string;
  isPublic: boolean;
  shopId: string | null;
  createdBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CategoryRecord {
  id: string;
  name: string;
  isPublic: boolean;
  shopId: string | null;
  createdAt: Date;
  updatedAt: Date;
}
