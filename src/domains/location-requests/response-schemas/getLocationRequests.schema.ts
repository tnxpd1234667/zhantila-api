import type { LocationRequestLocationType } from "../types/getLocationRequests.type";
import type { LocationRequestStatus } from "../../../Infrastructure/postgres-sequelize/models/LocationRequests";
import type { PaginationResponse } from "../../../shared/types/pagination";

export interface GetLocationRequestResponse {
  id: string;
  requested_name: string;
  requested_type: LocationRequestLocationType;
  parent_location: { id: string; name: string } | null;
  country_code: string;
  latitude: number | null;
  longitude: number | null;
  status: LocationRequestStatus;
  requested_by_user_id: string | null;
  requested_by_user: { id: string; display_name: string } | null;
  created_at: Date;
  updated_at: Date;
}

export type GetOneLocationRequestResponse = GetLocationRequestResponse;

export type GetAllLocationRequestsResponse =
  PaginationResponse<GetLocationRequestResponse>;
