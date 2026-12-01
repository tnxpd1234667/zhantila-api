import "dotenv/config";
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { OpenApiGeneratorV31 } from "@asteasolutions/zod-to-openapi";
import { getOpenApiDocumentConfig } from "./Document";
import { registerOpenAPIDefinitions, registry } from "./Register";

type GeneratedDocument = ReturnType<
  InstanceType<typeof OpenApiGeneratorV31>["generateDocument"]
>;

const projectRoot = path.resolve(__dirname, "../../..");
export const DEFAULT_OPENAPI_OUTPUT_PATH = path.join(
  projectRoot,
  "docs",
  "openapi3.x.json",
);

function serializeDocument(document: GeneratedDocument): string {
  const serialized = `${JSON.stringify(document, null, 2)}\n`;
  JSON.parse(serialized);

  return serialized;
}

export function generateOpenApiDocument(): GeneratedDocument {
  try {
    registerOpenAPIDefinitions();

    return new OpenApiGeneratorV31(registry.definitions).generateDocument(
      getOpenApiDocumentConfig(),
    );
  } catch (error) {
    throw new Error("Failed to generate the OpenAPI document.", { cause: error });
  }
}

export async function writeOpenApiDocument(
  outputPath: string = DEFAULT_OPENAPI_OUTPUT_PATH,
): Promise<void> {
  const document = generateOpenApiDocument();
  const serialized = serializeDocument(document);
  const outputDirectory = path.dirname(outputPath);
  const temporaryPath = path.join(
    outputDirectory,
    `.openapi3.x.${process.pid}.tmp`,
  );

  await mkdir(outputDirectory, { recursive: true });

  try {
    await writeFile(temporaryPath, serialized, "utf8");
    await rename(temporaryPath, outputPath);
  } catch (error) {
    await rm(temporaryPath, { force: true }).catch(() => undefined);
    throw new Error(`Failed to write the OpenAPI document to ${outputPath}.`, {
      cause: error,
    });
  }
}

if (require.main === module) {
  writeOpenApiDocument()
    .then(() => {
      console.log(`OpenAPI document written to ${DEFAULT_OPENAPI_OUTPUT_PATH}`);
    })
    .catch((error: unknown) => {
      console.error(error instanceof Error ? error.stack ?? error.message : error);
      process.exitCode = 1;
    });
}
