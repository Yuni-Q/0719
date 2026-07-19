import { Module } from "@nestjs/common";

import { HealthModule } from "./health/health.module.js";
import { ReadinessUnavailableError } from "./health/typeorm-database-readiness.js";

@Module({
  imports: [
    HealthModule.register({
      useValue: {
        check: (): Promise<never> =>
          Promise.reject(new ReadinessUnavailableError()),
      },
    }),
  ],
})
export class ContractAppModule {}
