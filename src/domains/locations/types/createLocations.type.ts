import type { LocationType } from "../../../Infrastructure/postgres-sequelize/models/Locations";

export interface CreateLocationRepositoryParams {
  id: string;
  name: string;
  type: LocationType;
  parentLocationId?: string;
  countryCode: string;
  latitude?: number;
  longitude?: number;
  createdAt: Date;
  updatedAt: Date;
}
