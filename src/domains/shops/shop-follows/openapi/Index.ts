import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { registerDeleteShopFollowOpenAPI } from "./paths/Delete-shop-follow";
import { registerFollowShopOpenAPI } from "./paths/Follow-shop";
import { registerGetShopFollowersOpenAPI } from "./paths/Get-shop-followers";
import { registerGetUserFollowingOpenAPI } from "./paths/Get-user-following";
import { registerIsFollowingShopOpenAPI } from "./paths/Is-following-shop";

export function registerShopFollowsOpenAPI(registry: OpenAPIRegistry): void {
  registerFollowShopOpenAPI(registry);
  registerGetShopFollowersOpenAPI(registry);
  registerGetUserFollowingOpenAPI(registry);
  registerIsFollowingShopOpenAPI(registry);
  registerDeleteShopFollowOpenAPI(registry);
}
