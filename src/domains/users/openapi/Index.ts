import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { registerAuthCallbackOpenAPI } from "./paths/Auth-callback";
import { registerCreateUserOpenAPI } from "./paths/Create-user";
import { registerDeleteOneUserOpenAPI } from "./paths/Delete-one-user";
import { registerDeleteUserOpenAPI } from "./paths/Delete-user";
import { registerGetAllUsersOpenAPI } from "./paths/Get-all-users";
import { registerGetOneUserOpenAPI } from "./paths/Get-one-user";
import { registerGetUserOpenAPI } from "./paths/Get-user";
import { registerLoginUserOpenAPI } from "./paths/Login-user";
import { registerUpdateUserRoleOpenAPI } from "./paths/Update-user-role";
import { registerUpdateUserOpenAPI } from "./paths/Update-user";

export function registerUsersOpenAPI(registry: OpenAPIRegistry): void {
  registerCreateUserOpenAPI(registry);
  registerLoginUserOpenAPI(registry);
  registerAuthCallbackOpenAPI(registry);
  registerGetUserOpenAPI(registry);
  registerGetOneUserOpenAPI(registry);
  registerGetAllUsersOpenAPI(registry);
  registerUpdateUserOpenAPI(registry);
  registerUpdateUserRoleOpenAPI(registry);
  registerDeleteUserOpenAPI(registry);
  registerDeleteOneUserOpenAPI(registry);
}
