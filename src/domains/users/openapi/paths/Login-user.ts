import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { inlineApiErrorResponse } from "../../../../Infrastructure/openapi/Document";

export function registerLoginUserOpenAPI(registry: OpenAPIRegistry): void {
  registry.registerPath({
    method: "get",
    path: "/auth/keycloak/login",
    operationId: "startKeycloakLogin",
    summary: "Start Keycloak login",
    description:
      "Redirects the client to Keycloak to authenticate an existing Zhantila user.",
    tags: ["Users", "Authentication"],
    responses: {
      302: {
        description: "Redirect to the Keycloak login page.",
        headers: {
          Location: {
            description: "Keycloak authorization URL.",
            schema: {
              type: "string",
              format: "uri",
            },
          },
        },
      },
      500: inlineApiErrorResponse("Keycloak login could not be started."),
    },
  });
}
