import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { registerCreateLocationRequestOpenAPI } from "./paths/Create-location-request";
import { registerDeleteLocationRequestOpenAPI } from "./paths/Delete-location-request";
import { registerGetAllLocationRequestsOpenAPI } from "./paths/Get-all-location-requests";
import { registerGetOneLocationRequestOpenAPI } from "./paths/Get-one-location-request";
import { registerUpdateLocationRequestOpenAPI } from "./paths/Update-location-request";

export function registerLocationRequestsOpenAPI(registry: OpenAPIRegistry): void {
  registerCreateLocationRequestOpenAPI(registry);
  registerGetAllLocationRequestsOpenAPI(registry);
  registerGetOneLocationRequestOpenAPI(registry);
  registerUpdateLocationRequestOpenAPI(registry);
  registerDeleteLocationRequestOpenAPI(registry);
}
