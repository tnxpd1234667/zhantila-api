import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import {
  inlineApiErrorResponse,
  sessionCookieSecurityRequirement,
} from "../Document";

export function registerAuthTestOpenAPI(registry: OpenAPIRegistry): void {
  registry.registerPath({
    method: "get",
    path: "/api/v1/public/auth/test",
    operationId: "getAuthenticatedSession",
    summary: "Inspect the authenticated session",
    description:
      "Diagnostic endpoint that returns the session attached to a valid cookie. Unlike the standard envelope, this route returns status, message, and data directly.",
    tags: ["Diagnostics"],
    security: sessionCookieSecurityRequirement,
    responses: {
      200: {
        description: "The session resolved from the authenticated cookie.",
        content: {
          "application/json": {
            schema: z.object({
              status: z
                .boolean()
                .describe("Whether an authenticated session was resolved."),
              message: z
                .string()
                .describe("Human-readable authentication result."),
              data: z
                .object({
                  userId: z.uuid().describe("Authenticated user UUID."),
                  createdAt: z
                    .string()
                    .describe("Session creation timestamp."),
                })
                .nullable()
                .describe("Resolved session data, or null."),
            }),
          },
        },
      },
      401: inlineApiErrorResponse("Authentication is required."),
      500: inlineApiErrorResponse("Internal server error."),
    },
  });
}
