import type { LocationRequestLocationType } from "../types/getLocationRequests.type";
import type { LocationRequestStatus } from "../../../Infrastructure/postgres-sequelize/models/LocationRequests";

export interface UpdateLocationRequestResponse {
  id: string;
  requested_name: string;
  requested_type: LocationRequestLocationType;
  parent_location_id: string | null;
  country_code: string;
  latitude: number | null;
  longitude: number | null;
  status: LocationRequestStatus;
  requested_by_user_id: string;
  created_at: Date;
  updated_at: Date;
}
