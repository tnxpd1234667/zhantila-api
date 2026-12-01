import type { LocationType } from "../../../Infrastructure/postgres-sequelize/models/Locations";

export interface UpdateLocationRepositoryParams {
  name?: string;
  type?: Exclude<LocationType, "city">;
  parent_location_id?: string | null;
  country_code?: string;
  latitude?: number | null;
  longitude?: number | null;
}
