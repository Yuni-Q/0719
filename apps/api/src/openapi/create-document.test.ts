import { DataSource } from "typeorm";
import { afterEach, describe, expect, it, vi } from "vitest";

import { API_CONTROLLER_TYPES } from "../health/health.contract.js";
import { HealthModule } from "../health/health.module.js";
import { ReadinessUnavailableError } from "../health/typeorm-database-readiness.js";
import { createOpenApiDocument } from "./create-document.js";

describe("createOpenApiDocument", () => {
  const originalDatabaseUrl = process.env.DATABASE_URL;

  afterEach(() => {
    vi.restoreAllMocks();
    if (originalDatabaseUrl === undefined) {
      delete process.env.DATABASE_URL;
    } else {
      process.env.DATABASE_URL = originalDatabaseUrl;
    }
  });

  it("creates the health contract without initializing a database", async () => {
    delete process.env.DATABASE_URL;
    const initialize = vi.spyOn(DataSource.prototype, "initialize");

    const document = await createOpenApiDocument();

    expect(initialize).not.toHaveBeenCalled();
    const liveResponse = document.paths["/api/v1/health/live"]?.get?.responses?.[200];
    const readyResponse = document.paths["/api/v1/health/ready"]?.get?.responses?.[200];
    const unavailableResponse =
      document.paths["/api/v1/health/ready"]?.get?.responses?.[503];

    expect(liveResponse).toHaveProperty("content.application/json.schema");
    expect(readyResponse).toHaveProperty("content.application/json.schema");
    expect(unavailableResponse).toHaveProperty("content.application/json.schema");
  });

  it("uses the shared controller contract in health composition", () => {
    const dynamicModule = HealthModule.register({
      useValue: {
        check: (): Promise<never> =>
          Promise.reject(new ReadinessUnavailableError()),
      },
    });

    expect(dynamicModule.controllers).toEqual([...API_CONTROLLER_TYPES]);
  });
});
