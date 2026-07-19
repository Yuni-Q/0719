import { Controller, Get, Inject } from "@nestjs/common";

import { DATABASE_READINESS } from "../database/database.tokens.js";
import type { DatabaseReadiness } from "./typeorm-database-readiness.js";

@Controller("health")
export class HealthController {
  constructor(
    @Inject(DATABASE_READINESS)
    private readonly databaseReadiness: DatabaseReadiness,
  ) {}

  @Get("live")
  live(): { status: "ok" } {
    return { status: "ok" };
  }

  @Get("ready")
  async ready(): Promise<{
    status: "ok";
    checks: { database: "up" };
  }> {
    return {
      status: "ok",
      checks: await this.databaseReadiness.check(),
    };
  }
}
