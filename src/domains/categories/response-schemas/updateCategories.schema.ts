import type { CreateCategoryData } from "./createCategories.schema";

export interface UpdateCategoryResponse {
  success: true;
  message: "category updated successfully";
  data: CreateCategoryData;
}
