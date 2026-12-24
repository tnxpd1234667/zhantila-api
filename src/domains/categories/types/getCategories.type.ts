export interface GetCategoryRecord {
  id: string;
  name: string;
  isPublic: boolean;
  shopId: string | null;
  createdAt: Date;
  updatedAt: Date;
}
