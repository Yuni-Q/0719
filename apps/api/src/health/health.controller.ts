import { Controller, Get, Inject } from "@nestjs/common";
import { ApiOkResponse, ApiServiceUnavailableResponse } from "@nestjs/swagger";

import { DATABASE_READINESS } from "../database/database.tokens.js";
import {
  HealthLiveResponse,
  HealthReadyResponse,
  HealthUnavailableResponse,
} from "./health.responses.js";
import type { DatabaseReadiness } from "./typeorm-database-readiness.js";

@Controller("health")
export class HealthController {
  constructor(
    @Inject(DATABASE_READINESS)
    private readonly databaseReadiness: DatabaseReadiness,
  ) {}

  @Get("live")
  @ApiOkResponse({ type: HealthLiveResponse })
  live(): { status: "ok" } {
    return { status: "ok" };
  }

  @Get("ready")
  @ApiOkResponse({ type: HealthReadyResponse })
  @ApiServiceUnavailableResponse({ type: HealthUnavailableResponse })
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
