import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import { inlineSuccessResponse } from "../Document";

export function registerHealthOpenAPI(registry: OpenAPIRegistry): void {
  registry.registerPath({
    method: "get",
    path: "/api/v1/public/health",
    operationId: "getHealth",
    summary: "Check API health",
    description:
      "Returns a public health indicator confirming the API process is running.",
    tags: ["Health"],
    responses: {
      200: inlineSuccessResponse(
        "The API is healthy.",
        "Zhantila API is running successfully.",
        z.object({
          status: z.literal("healthy").describe("Health status indicator."),
        }),
      ),
    },
  });
}
