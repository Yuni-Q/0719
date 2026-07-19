import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";

import { createOpenApiDocument } from "./create-document.js";

function parseOutputPath(arguments_: string[]): string {
  const outputIndex = arguments_.indexOf("--output");
  const output = outputIndex === -1 ? undefined : arguments_[outputIndex + 1];
  if (output === undefined || output.length === 0) {
    throw new Error("Usage: openapi:generate -- --output <path>");
  }
  return resolve(process.cwd(), output);
}

async function main(): Promise<void> {
  const outputPath = parseOutputPath(process.argv.slice(2));
  const document = await createOpenApiDocument();
  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, `${JSON.stringify(document, null, 2)}\n`, "utf8");
}

void main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "OpenAPI generation failed";
  console.error(message);
  process.exitCode = 1;
});
