export interface CreateLocationResponse {
  id: string;
  name: string;
  type: "country" | "district" | "neighborhood";
  parent_location_id: string | null;
  country_code: string;
  latitude: string | null;
  longitude: string | null;
  created_at: string;
  updated_at: string;
}
