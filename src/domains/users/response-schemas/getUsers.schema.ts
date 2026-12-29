import type { PaginationResponse } from "../../../shared/types/pagination";
import type { UserLocationPreference } from "../../../Infrastructure/postgres-sequelize/models/Users";

export interface GetOneUser {
  id: string;
  keycloak_subject: string;
  email: string;
  display_name: string;
  ref_code?: string | null;
  location_id: string;
  location_preference?: UserLocationPreference | null;
  userRoleIds: string[];
  created_at: Date;
  updated_at: Date;
}

export type GetAllUsers = PaginationResponse<GetOneUser>;
