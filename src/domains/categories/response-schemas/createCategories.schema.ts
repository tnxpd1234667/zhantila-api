export interface CreateCategoryData {
  id: number;
  name: string;
  is_public: boolean;
  shop_id?: number | null;
  created_by?: number | null;
  created_at: Date;
  updated_at: Date;
}

export interface CreateCategoryResponse {
  success: true;
  message: "category created successfully";
  data: CreateCategoryData;
}
