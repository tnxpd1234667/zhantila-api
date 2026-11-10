import type { Users } from "../../../Infrastructure/postgres-sequelize/models/Users";
import type { PaginationQuery } from "../../../shared/types/pagination";

export interface GetAllUsersParams extends PaginationQuery {
  search?: string;
  order: "asc" | "desc";
  location_id?: string;
  getDeletedUsers: boolean;
}

export type UserWithRoleIds = Users & {
  userRoleIds: string[];
};
