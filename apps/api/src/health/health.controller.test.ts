import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";

import { configureApp } from "../configure-app.js";
import { HealthModule } from "./health.module.js";
import {
  ReadinessUnavailableError,
  type DatabaseReadiness,
} from "./typeorm-database-readiness.js";

describe("HealthController", () => {
  let app: INestApplication | undefined;

  afterEach(async () => {
    await app?.close();
  });

  async function createApp(readiness: DatabaseReadiness): Promise<INestApplication> {
    const module = await Test.createTestingModule({
      imports: [HealthModule.register({ useValue: readiness })],
    }).compile();

    app = module.createNestApplication();
    configureApp(app, { nodeEnv: "test", logLevels: false });
    await app.init();
    return app;
  }

  it("reports liveness without checking the database", async () => {
    const check = vi.fn<DatabaseReadiness["check"]>();
    const testApp = await createApp({ check });

    await request(testApp.getHttpServer())
      .get("/api/v1/health/live")
      .expect(200, { status: "ok" });

    expect(check).not.toHaveBeenCalled();
  });

  it("reports readiness when the database is available", async () => {
    const testApp = await createApp({
      check: vi.fn().mockResolvedValue({ database: "up" as const }),
    });

    await request(testApp.getHttpServer())
      .get("/api/v1/health/ready")
      .expect(200, { status: "ok", checks: { database: "up" } });
  });

  it("maps a readiness failure to the exact unavailable contract", async () => {
    const testApp = await createApp({
      check: vi.fn().mockRejectedValue(new ReadinessUnavailableError()),
    });

    await request(testApp.getHttpServer())
      .get("/api/v1/health/ready")
      .expect(503, { status: "error", checks: { database: "down" } });
  });
});
