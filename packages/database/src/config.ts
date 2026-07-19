import "reflect-metadata";

import { DataSource } from "typeorm";
import { z } from "zod";

import { entities } from "./entities/index.js";
import { migrations } from "./migrations/index.js";

const databaseEnvironmentSchema = z.object({
  DATABASE_URL: z.url(),
  DB_POOL_MAX: z.coerce.number().int().positive().default(10),
  DB_IDLE_TIMEOUT_MS: z.coerce.number().int().positive().default(10_000),
});

export type DatabaseConfigMode = "runtime" | "test";

export interface DatabaseConfig {
  url: string;
  synchronize: false;
  poolMax: number;
  idleTimeoutMs: number;
  connectionTimeoutMs: number;
  queryTimeoutMs: number;
}

export function assertSafeTestDatabase(
  url: string,
  nodeEnv: string | undefined,
): void {
  if (nodeEnv !== "test") {
    throw new Error("Test database access requires NODE_ENV=test");
  }

  const databaseName = new URL(url).pathname.split("/").filter(Boolean).at(-1);
  if (databaseName === undefined || !databaseName.endsWith("_test")) {
    throw new Error("Test database name must end in _test");
  }
}

export function createDatabaseConfig(
  env: NodeJS.ProcessEnv,
  mode: DatabaseConfigMode,
): DatabaseConfig {
  const parsed = databaseEnvironmentSchema.parse({
    DATABASE_URL: env.DATABASE_URL,
    DB_POOL_MAX: env.DB_POOL_MAX,
    DB_IDLE_TIMEOUT_MS: env.DB_IDLE_TIMEOUT_MS,
  });

  if (mode === "test") {
    assertSafeTestDatabase(parsed.DATABASE_URL, env.NODE_ENV);
  }

  const operationTimeoutMs = mode === "test" ? 1_000 : 2_000;

  return {
    url: parsed.DATABASE_URL,
    synchronize: false,
    poolMax: parsed.DB_POOL_MAX,
    idleTimeoutMs: parsed.DB_IDLE_TIMEOUT_MS,
    connectionTimeoutMs: operationTimeoutMs,
    queryTimeoutMs: operationTimeoutMs,
  };
}

export function createAppDataSource(env: NodeJS.ProcessEnv): DataSource {
  const config = createDatabaseConfig(
    env,
    env.NODE_ENV === "test" ? "test" : "runtime",
  );

  return new DataSource({
    type: "postgres",
    url: config.url,
    synchronize: false,
    entities,
    migrations,
    extra: {
      max: config.poolMax,
      idleTimeoutMillis: config.idleTimeoutMs,
      connectionTimeoutMillis: config.connectionTimeoutMs,
      query_timeout: config.queryTimeoutMs,
      statement_timeout: config.queryTimeoutMs,
    },
  });
}
