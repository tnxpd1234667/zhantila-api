import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { registerShopFollowsOpenAPI } from "../shop-follows/openapi/Index";
import { registerCreateShopOpenAPI } from "./paths/Create-shop";
import { registerDeleteShopOpenAPI } from "./paths/Delete-shop";
import { registerGetAllShopsOpenAPI } from "./paths/Get-all-shops";
import { registerGetOneShopOpenAPI } from "./paths/Get-one-shop";
import { registerUpdateShopOpenAPI } from "./paths/Update-shop";

export function registerShopsOpenAPI(registry: OpenAPIRegistry): void {
  registerCreateShopOpenAPI(registry);
  registerGetAllShopsOpenAPI(registry);
  registerGetOneShopOpenAPI(registry);
  registerUpdateShopOpenAPI(registry);
  registerDeleteShopOpenAPI(registry);
  registerShopFollowsOpenAPI(registry);
}
