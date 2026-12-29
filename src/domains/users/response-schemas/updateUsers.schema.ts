import type { UserLocationPreference } from "../../../Infrastructure/postgres-sequelize/models/Users";

export interface UpdateUser {
  id: string;
  display_name: string;
  location_id: string;
  location_preference: UserLocationPreference | null;
  updated_at: Date;
}

export interface UpdateUserRole {
  user_role_id: string;
  role_id: string;
}
