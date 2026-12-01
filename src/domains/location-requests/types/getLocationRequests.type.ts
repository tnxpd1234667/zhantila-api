import type { LocationRequestStatus } from "../../../Infrastructure/postgres-sequelize/models/LocationRequests";
import type { PaginationResponse } from "../../../shared/types/pagination";

export type LocationRequestLocationType =
  | "country"
  | "city"
  | "district"
  | "neighborhood";

export interface GetAllLocationRequestsParams {
  limit: number;
  page: number;
  order: "asc" | "desc";
  search?: string;
  requested_type?: LocationRequestLocationType;
  parent_location_id?: string;
  requested_by_user_id?: string;
  status?: LocationRequestStatus;
  country_code?: string;
}

export interface LocationRequestRecord {
  id: string;
  requested_name: string;
  requested_type: LocationRequestLocationType;
  parent_location_id: string | null;
  country_code: string;
  latitude: number | null;
  longitude: number | null;
  status: LocationRequestStatus;
  requested_by_user_id: string | null;
  created_at: Date;
  updated_at: Date;
}

export type LocationRequestsPage = PaginationResponse<LocationRequestRecord>;
