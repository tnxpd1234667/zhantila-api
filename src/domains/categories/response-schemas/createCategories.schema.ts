export interface CreateCategoryData {
  id: string;
  name: string;
  is_public: boolean;
  shop_id?: string | null;
  created_by?: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface CreateCategoryResponse {
  success: true;
  message: "category created successfully";
  data: CreateCategoryData;
}
