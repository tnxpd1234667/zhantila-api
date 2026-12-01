import { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { registerLocationRequestsOpenAPI } from "../../domains/location-requests/openapi/Index";
import { registerLocationsOpenAPI } from "../../domains/locations/openapi/Index";
import { registerShopsOpenAPI } from "../../domains/shops/openapi/Index";
import { registerUsersOpenAPI } from "../../domains/users/openapi/Index";
import { registerGlobalOpenApiComponents } from "./Document";
import { registerAuthTestOpenAPI } from "./paths/Auth-test";
import { registerHealthOpenAPI } from "./paths/Health";

export const registry = new OpenAPIRegistry();

let definitionsRegistered = false;

export function registerOpenAPIDefinitions(): OpenAPIRegistry {
  if (definitionsRegistered) {
    return registry;
  }

  registerGlobalOpenApiComponents(registry);
  registerUsersOpenAPI(registry);
  registerShopsOpenAPI(registry);
  registerLocationsOpenAPI(registry);
  registerLocationRequestsOpenAPI(registry);
  registerHealthOpenAPI(registry);
  registerAuthTestOpenAPI(registry);
  definitionsRegistered = true;

  return registry;
}
