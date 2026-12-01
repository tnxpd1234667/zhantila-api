export interface UpdateLocationResponse {
  id: string;
  name: string;
  type: "country" | "district" | "neighborhood";
  parent_location_id: string | null;
  country_code: string;
  latitude: number | null;
  longitude: number | null;
  created_at: Date;
  updated_at: Date;
}
