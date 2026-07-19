import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { afterEach, describe, expect, it } from "vitest";

import { configureApp } from "../configure-app.js";
import { HealthModule } from "./health.module.js";
import {
  ReadinessUnavailableError,
  type DatabaseReadiness,
} from "./typeorm-database-readiness.js";

class MutableDatabaseReadiness implements DatabaseReadiness {
  available = true;

  check(): Promise<{ database: "up" }> {
    return this.available
      ? Promise.resolve({ database: "up" })
      : Promise.reject(new ReadinessUnavailableError());
  }
}

describe("post-start health transitions", () => {
  let app: INestApplication | undefined;

  afterEach(async () => {
    await app?.close();
  });

  it("keeps liveness up while readiness follows an outage and recovery", async () => {
    const readiness = new MutableDatabaseReadiness();
    const module = await Test.createTestingModule({
      imports: [HealthModule.register({ useValue: readiness })],
    }).compile();
    app = module.createNestApplication();
    configureApp(app, { nodeEnv: "test", logLevels: false });
    await app.init();

    await request(app.getHttpServer())
      .get("/api/v1/health/live")
      .expect(200, { status: "ok" });
    await request(app.getHttpServer())
      .get("/api/v1/health/ready")
      .expect(200, { status: "ok", checks: { database: "up" } });

    readiness.available = false;
    const startedAt = performance.now();
    await request(app.getHttpServer())
      .get("/api/v1/health/ready")
      .expect(503, { status: "error", checks: { database: "down" } });
    expect(performance.now() - startedAt).toBeLessThan(650);
    await request(app.getHttpServer())
      .get("/api/v1/health/live")
      .expect(200, { status: "ok" });

    readiness.available = true;
    await request(app.getHttpServer())
      .get("/api/v1/health/ready")
      .expect(200, { status: "ok", checks: { database: "up" } });
  });
});
