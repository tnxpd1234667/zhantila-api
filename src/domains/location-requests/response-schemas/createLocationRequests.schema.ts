import type { LocationRequestLocationType } from "../types/getLocationRequests.type";
import type { LocationRequestStatus } from "../../../Infrastructure/postgres-sequelize/models/LocationRequests";

export interface CreateLocationRequestsResponse {
  id: string;
  requested_name: string;
  requested_type: LocationRequestLocationType;
  parent_location: string | null;
  country_code: string;
  latitude: number | null;
  longitude: number | null;
  status: LocationRequestStatus;
  requested_by_user: string | null;
}
