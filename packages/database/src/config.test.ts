import type { DataSource } from "typeorm";
import { describe, expect, it } from "vitest";

import * as configModule from "./config.js";

interface DatabaseConfig {
  url: string;
  synchronize: false;
  poolMax: number;
  idleTimeoutMs: number;
  connectionTimeoutMs: number;
  queryTimeoutMs: number;
}

type ConfigMode = "runtime" | "test";

type ConfigModule = {
  createDatabaseConfig?: (
    env: NodeJS.ProcessEnv,
    mode: ConfigMode,
  ) => DatabaseConfig;
  assertSafeTestDatabase?: (url: string, nodeEnv: string | undefined) => void;
  createAppDataSource?: (env: NodeJS.ProcessEnv) => DataSource;
};

const createDatabaseConfig = (configModule as ConfigModule)
  .createDatabaseConfig;
const assertSafeTestDatabase = (configModule as ConfigModule)
  .assertSafeTestDatabase;
const createAppDataSource = (configModule as ConfigModule).createAppDataSource;

const runtimeUrl = "postgresql://postgres:postgres@localhost:5432/project0719";
const testUrl =
  "postgresql://postgres:postgres@localhost:55432/project0719_test";

function requireConfigFunctions() {
  expect(createDatabaseConfig).toBeTypeOf("function");
  expect(assertSafeTestDatabase).toBeTypeOf("function");

  return { createDatabaseConfig, assertSafeTestDatabase };
}

describe("createDatabaseConfig", () => {
  it("uses development pool and timeout defaults with synchronization disabled", () => {
    const functions = requireConfigFunctions();
    if (functions.createDatabaseConfig === undefined) return;

    expect(
      functions.createDatabaseConfig(
        { DATABASE_URL: runtimeUrl, NODE_ENV: "development" },
        "runtime",
      ),
    ).toEqual({
      url: runtimeUrl,
      synchronize: false,
      poolMax: 10,
      idleTimeoutMs: 10_000,
      connectionTimeoutMs: 2_000,
      queryTimeoutMs: 2_000,
    });
  });

  it("accepts explicit positive pool overrides", () => {
    const functions = requireConfigFunctions();
    if (functions.createDatabaseConfig === undefined) return;

    expect(
      functions.createDatabaseConfig(
        {
          DATABASE_URL: runtimeUrl,
          NODE_ENV: "development",
          DB_POOL_MAX: "4",
          DB_IDLE_TIMEOUT_MS: "2500",
        },
        "runtime",
      ),
    ).toMatchObject({ poolMax: 4, idleTimeoutMs: 2_500 });
  });

  it("rejects malformed database URLs", () => {
    const functions = requireConfigFunctions();
    if (functions.createDatabaseConfig === undefined) return;

    expect(() =>
      functions.createDatabaseConfig(
        { DATABASE_URL: "not-a-url", NODE_ENV: "development" },
        "runtime",
      ),
    ).toThrow();
  });

  it.each([
    ["DB_POOL_MAX", "0"],
    ["DB_POOL_MAX", "-1"],
    ["DB_IDLE_TIMEOUT_MS", "0"],
    ["DB_IDLE_TIMEOUT_MS", "-1"],
  ])("rejects non-positive %s values", (key, value) => {
    const functions = requireConfigFunctions();
    if (functions.createDatabaseConfig === undefined) return;

    expect(() =>
      functions.createDatabaseConfig(
        { DATABASE_URL: runtimeUrl, NODE_ENV: "development", [key]: value },
        "runtime",
      ),
    ).toThrow();
  });

  it("uses one-second connection and query timeouts in test mode", () => {
    const functions = requireConfigFunctions();
    if (functions.createDatabaseConfig === undefined) return;

    expect(
      functions.createDatabaseConfig(
        { DATABASE_URL: testUrl, NODE_ENV: "test" },
        "test",
      ),
    ).toMatchObject({ connectionTimeoutMs: 1_000, queryTimeoutMs: 1_000 });
  });
});

describe("assertSafeTestDatabase", () => {
  it("requires a database name ending in _test", () => {
    const functions = requireConfigFunctions();
    if (functions.assertSafeTestDatabase === undefined) return;

    expect(() =>
      functions.assertSafeTestDatabase(runtimeUrl, "test"),
    ).toThrow(/_test/);
  });

  it("requires NODE_ENV=test", () => {
    const functions = requireConfigFunctions();
    if (functions.assertSafeTestDatabase === undefined) return;

    expect(() =>
      functions.assertSafeTestDatabase(testUrl, "development"),
    ).toThrow(/NODE_ENV=test/);
  });

  it("accepts an isolated test database in the test environment", () => {
    const functions = requireConfigFunctions();
    if (functions.assertSafeTestDatabase === undefined) return;

    expect(() => functions.assertSafeTestDatabase(testUrl, "test")).not.toThrow();
  });
});

describe("createAppDataSource", () => {
  it("maps validated configuration to PostgreSQL driver options", () => {
    expect(createAppDataSource).toBeTypeOf("function");
    if (createAppDataSource === undefined) return;

    const source = createAppDataSource({
      DATABASE_URL: runtimeUrl,
      NODE_ENV: "development",
    });

    expect(source.options).toMatchObject({
      type: "postgres",
      url: runtimeUrl,
      synchronize: false,
      entities: [],
      migrations: [],
      extra: {
        max: 10,
        idleTimeoutMillis: 10_000,
        connectionTimeoutMillis: 2_000,
        query_timeout: 2_000,
        statement_timeout: 2_000,
      },
    });
  });

  it("uses the guarded test configuration for NODE_ENV=test", () => {
    expect(createAppDataSource).toBeTypeOf("function");
    if (createAppDataSource === undefined) return;

    const source = createAppDataSource({
      DATABASE_URL: testUrl,
      NODE_ENV: "test",
    });

    expect(source.options).toMatchObject({
      url: testUrl,
      extra: {
        connectionTimeoutMillis: 1_000,
        query_timeout: 1_000,
        statement_timeout: 1_000,
      },
    });
  });
});

describe("public package boundary", () => {
  it("can be imported without DATABASE_URL", async () => {
    const originalUrl = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL;

    try {
      await expect(import("./index.js")).resolves.toBeDefined();
    } finally {
      if (originalUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = originalUrl;
    }
  });
});
