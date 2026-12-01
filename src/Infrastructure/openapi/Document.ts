import {
  extendZodWithOpenApi,
  type OpenAPIRegistry,
  type OpenApiGeneratorV31,
} from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import { SESSION_COOKIE_NAME } from "../http/Cookie";

extendZodWithOpenApi(z);

export type OpenApiDocumentConfig = Parameters<
  OpenApiGeneratorV31["generateDocument"]
>[0];

const projectVersion = require("../../../package.json").version as string;

export const SESSION_COOKIE_SECURITY_SCHEME = "sessionCookie";

export const sessionCookieSecurityRequirement: Array<Record<string, string[]>> = [
  { [SESSION_COOKIE_SECURITY_SCHEME]: [] },
];

const apiErrorDetailSchema = z.union([
  z.string().describe("Human-readable error detail."),
  z
    .array(
      z.object({
        path: z.string().describe("Dot-separated path of the invalid field."),
        message: z.string().describe("Validation failure message."),
      }),
    )
    .describe("Field-level validation failures."),
  z.null().describe("No additional detail is available."),
]);

export function inlineApiErrorResponse(description: string) {
  return {
    description,
    content: {
      "application/json": {
        schema: z.object({
          success: z.literal(false).describe("Always false for an error response."),
          message: z.string().describe("Human-readable error message."),
          detail: apiErrorDetailSchema.describe("Additional error detail."),
        }),
      },
    },
  };
}

type OpenApiShapeField = z.ZodRawShape[string];

export function inlineAtLeastOneFieldSchema(
  shape: z.ZodRawShape,
): z.ZodType {
  const entries = Object.entries(shape) as Array<[string, OpenApiShapeField]>;
  const variants = entries.map(([requiredKey]) => {
    const variantShape: Record<string, OpenApiShapeField> = {};

    for (const [key, field] of entries) {
      variantShape[key] =
        key === requiredKey && field instanceof z.ZodOptional
          ? field.unwrap()
          : field;
    }

    return z.object(variantShape);
  });

  return z.union(variants as unknown as Parameters<typeof z.union>[0]);
}

export function inlineSuccessResponse<T extends z.ZodType>(
  description: string,
  message: string,
  dataSchema: T,
) {
  return {
    description,
    content: {
      "application/json": {
        schema: z.object({
          success: z.literal(true).describe("Always true for a successful response."),
          message: z
            .literal(message)
            .describe("Success message returned by the controller."),
          data: dataSchema,
        }),
      },
    },
  };
}

export function getOpenApiDocumentConfig(): OpenApiDocumentConfig {
  const port = Number(process.env.PORT) || 5000;
  const configuredBaseUrl = process.env.BASE_URL || `http://localhost:${port}`;

  return {
    openapi: "3.1.0",
    info: {
      title: "Zhantila API",
      version: projectVersion,
      description: "Backend marketplace API for the Zhantila platform.",
    },
    servers: [{ url: configuredBaseUrl.replace(/\/+$/, "") }],
  };
}

export function registerGlobalOpenApiComponents(registry: OpenAPIRegistry): void {
  registry.registerComponent(
    "securitySchemes",
    SESSION_COOKIE_SECURITY_SCHEME,
    {
      type: "apiKey",
      in: "cookie",
      name: SESSION_COOKIE_NAME,
      description: "HttpOnly session cookie issued after authentication.",
    },
  );
}
