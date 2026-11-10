export interface UpdateUser {
  id: string;
  display_name: string;
  location_id: string;
  updated_at: Date;
}

export interface UpdateUserRole {
  user_role_id: string;
  role_id: string;
}
