import type { LocationRequestLocationType } from "./getLocationRequests.type";
import type { LocationRequestStatus } from "../../../Infrastructure/postgres-sequelize/models/LocationRequests";

export interface CreateLocationRequestRepositoryParams {
  requested_name: string;
  requested_type: LocationRequestLocationType;
  parent_location_id?: string | null;
  country_code: string;
  latitude?: number;
  longitude?: number;
  status: LocationRequestStatus;
  requested_by_user_id: string;
}
