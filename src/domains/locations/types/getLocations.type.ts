import type { LocationType } from "../../../Infrastructure/postgres-sequelize/models/Locations";

export interface GetAllLocationsParams {
  limit: number;
  page: number;
  order: "asc" | "desc";
  search?: string;
  type?: Exclude<LocationType, "city">;
  parentLocationId?: string;
  countryCode?: string;
}
