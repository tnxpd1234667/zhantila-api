import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import {
  inlineApiErrorResponse,
  inlineSuccessResponse,
} from "../../../../Infrastructure/openapi/Document";

const callbackQuerySchema = z
  .object({
    state: z
      .string()
      .describe("Opaque state value from the original Keycloak transaction."),
    code: z
      .string()
      .describe("Authorization code returned by Keycloak. Required unless error is present.")
      .optional(),
    error: z
      .string()
      .describe("Keycloak error code. When present, code may be omitted.")
      .optional(),
  })
  .refine(
    (query) => query.code !== undefined || query.error !== undefined,
    {
      message: "code is required unless error is present.",
      path: ["code"],
    },
  );

const authCallbackUserSchema = z.object({
  id: z.uuid(),
  email: z.email(),
  displayName: z.string(),
  refCode: z.string().nullable(),
  locationId: z.uuid(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export function registerAuthCallbackOpenAPI(registry: OpenAPIRegistry): void {
  registry.registerPath({
    method: "get",
    path: "/auth/keycloak/callback",
    operationId: "handleKeycloakCallback",
    summary: "Handle the Keycloak callback",
    description:
      "Validates the Keycloak callback and either registers a new user or logs in an existing user.",
    tags: ["Users", "Authentication"],
    request: {
      query: callbackQuerySchema,
    },
    responses: {
      201: inlineSuccessResponse(
        "The user was registered and a session was created.",
        "Registration successful",
        authCallbackUserSchema,
      ),
      200: inlineSuccessResponse(
        "The user was authenticated and a session was created.",
        "Login successful",
        authCallbackUserSchema,
      ),
      400: inlineApiErrorResponse("The callback parameters or identity are invalid."),
      404: inlineApiErrorResponse("No Zhantila account exists for this identity."),
      409: inlineApiErrorResponse("A Zhantila account already exists for this identity."),
      500: inlineApiErrorResponse("The callback could not be completed."),
      503: inlineApiErrorResponse("The session could not be created."),
    },
  });
}
