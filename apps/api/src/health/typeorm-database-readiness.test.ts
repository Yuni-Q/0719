import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import type { DataSource } from "typeorm";
import { afterEach, describe, expect, it, vi } from "vitest";

import { configureApp } from "../configure-app.js";
import { HealthModule } from "./health.module.js";
import {
  ReadinessUnavailableError,
  TypeOrmDatabaseReadiness,
} from "./typeorm-database-readiness.js";

function dataSourceWithQuery(
  query: (statement: string) => Promise<unknown>,
): DataSource {
  return { query } as unknown as DataSource;
}

describe("TypeOrmDatabaseReadiness", () => {
  let app: INestApplication | undefined;

  afterEach(async () => {
    vi.useRealTimers();
    await app?.close();
  });

  it("normalizes a stalled query after the 500 ms outer deadline", async () => {
    vi.useFakeTimers();
    const readiness = new TypeOrmDatabaseReadiness(
      dataSourceWithQuery(() => new Promise(() => undefined)),
    );

    const result = expect(readiness.check()).rejects.toBeInstanceOf(
      ReadinessUnavailableError,
    );
    await vi.advanceTimersByTimeAsync(500);

    await result;
  });

  it("normalizes a connection rejection", async () => {
    const readiness = new TypeOrmDatabaseReadiness(
      dataSourceWithQuery(() => Promise.reject(new Error("ECONNREFUSED"))),
    );

    await expect(readiness.check()).rejects.toBeInstanceOf(
      ReadinessUnavailableError,
    );
  });

  it("normalizes a query rejection", async () => {
    const readiness = new TypeOrmDatabaseReadiness(
      dataSourceWithQuery(() => Promise.reject(new Error("statement failed"))),
    );

    await expect(readiness.check()).rejects.toBeInstanceOf(
      ReadinessUnavailableError,
    );
  });

  it("reports the database as up after a successful query", async () => {
    const query = vi.fn().mockResolvedValue([{ one: 1 }]);
    const readiness = new TypeOrmDatabaseReadiness(dataSourceWithQuery(query));

    await expect(readiness.check()).resolves.toEqual({ database: "up" });
    expect(query).toHaveBeenCalledWith("SELECT 1");
  });

  it("bounds the real HTTP readiness response below 650 ms", async () => {
    const readiness = new TypeOrmDatabaseReadiness(
      dataSourceWithQuery(() => new Promise(() => undefined)),
    );
    const module = await Test.createTestingModule({
      imports: [HealthModule.register({ useValue: readiness })],
    }).compile();
    app = module.createNestApplication();
    configureApp(app, { nodeEnv: "test", logLevels: false });
    await app.init();

    const startedAt = performance.now();
    await request(app.getHttpServer())
      .get("/api/v1/health/ready")
      .expect(503, { status: "error", checks: { database: "down" } });

    expect(performance.now() - startedAt).toBeLessThan(650);
  });
});
