import { Module, type DynamicModule } from "@nestjs/common";
import type { DataSource } from "typeorm";

import { DatabaseModule } from "./database/database.module.js";
import { HealthModule } from "./health/health.module.js";
import { TypeOrmDatabaseReadiness } from "./health/typeorm-database-readiness.js";

@Module({})
export class AppModule {
  static register(dataSource: DataSource): DynamicModule {
    return {
      module: AppModule,
      imports: [
        DatabaseModule.register(dataSource),
        HealthModule.register({ useClass: TypeOrmDatabaseReadiness }),
      ],
    };
  }
}
