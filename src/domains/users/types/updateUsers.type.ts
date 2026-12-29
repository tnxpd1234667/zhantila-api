import type { UserLocationPreference } from "../../../Infrastructure/postgres-sequelize/models/Users";

export interface UpdateUserData {
  userId: string;
  displayName?: string;
  locationId?: string;
  locationPreference?: UserLocationPreference | null;
}
