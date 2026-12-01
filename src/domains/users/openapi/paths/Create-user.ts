import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { inlineApiErrorResponse } from "../../../../Infrastructure/openapi/Document";

export function registerCreateUserOpenAPI(registry: OpenAPIRegistry): void {
  registry.registerPath({
    method: "get",
    path: "/auth/keycloak/register",
    operationId: "startKeycloakRegistration",
    summary: "Start Keycloak registration",
    description:
      "Redirects the client to Keycloak to begin creating a Zhantila user account.",
    tags: ["Users", "Authentication"],
    responses: {
      302: {
        description: "Redirect to the Keycloak registration page.",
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
      500: inlineApiErrorResponse("Keycloak registration could not be started."),
    },
  });
}
