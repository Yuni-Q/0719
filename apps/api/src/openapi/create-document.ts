import type { OpenAPIObject } from "@nestjs/swagger";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";

import { createConfiguredApp } from "../configure-app.js";
import { ContractAppModule } from "../contract-app.module.js";

function sortValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortValue);
  if (value === null || typeof value !== "object") return value;

  return Object.fromEntries(
    Object.entries(value)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, child]) => [key, sortValue(child)]),
  );
}

export async function createOpenApiDocument(): Promise<OpenAPIObject> {
  const app = await createConfiguredApp(ContractAppModule, {
    nodeEnv: "test",
    logLevels: false,
  });

  try {
    await app.init();
    const config = new DocumentBuilder()
      .setTitle("project0719 API")
      .setVersion("1.0.0")
      .build();
    const document = SwaggerModule.createDocument(app, config);
    return sortValue(document) as OpenAPIObject;
  } finally {
    await app.close();
  }
}
