import type { PaginationResponse } from "../../../shared/types/pagination";

export interface GetOneUser {
  id: string;
  keycloak_subject: string;
  email: string;
  display_name: string;
  ref_code?: string | null;
  location_id: string;
  userRoleIds: string[];
  created_at: Date;
  updated_at: Date;
}

export type GetAllUsers = PaginationResponse<GetOneUser>;
