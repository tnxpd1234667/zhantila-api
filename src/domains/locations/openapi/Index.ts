import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { registerCreateLocationOpenAPI } from "./paths/Create-location";
import { registerDeleteLocationOpenAPI } from "./paths/Delete-location";
import { registerGetAllLocationsOpenAPI } from "./paths/Get-all-locations";
import { registerGetOneLocationOpenAPI } from "./paths/Get-one-location";
import { registerUpdateLocationOpenAPI } from "./paths/Update-location";

export function registerLocationsOpenAPI(registry: OpenAPIRegistry): void {
  registerGetAllLocationsOpenAPI(registry);
  registerGetOneLocationOpenAPI(registry);
  registerCreateLocationOpenAPI(registry);
  registerUpdateLocationOpenAPI(registry);
  registerDeleteLocationOpenAPI(registry);
}
