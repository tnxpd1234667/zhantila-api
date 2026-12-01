export interface GetHierarchicalLocationSchema {
  id: string;
  name: string;
  type: "country" | "district" | "neighborhood";
  country_code: string;
  latitude: number | null;
  longitude: number | null;
  child_locations: GetHierarchicalLocationSchema[];
}

export interface GetLocationSchema {
  id: string;
  name: string;
  type: "country" | "district" | "neighborhood";
  country_code: string;
  latitude: number | null;
  longitude: number | null;
  parent_location: { id: string; name: string } | null;
}
