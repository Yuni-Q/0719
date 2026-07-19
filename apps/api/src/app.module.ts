import { Module, type DynamicModule } from "@nestjs/common";
import { DataSource } from "typeorm";

import { DatabaseModule } from "./database/database.module.js";
import { HealthModule } from "./health/health.module.js";
import { TypeOrmDatabaseReadiness } from "./health/typeorm-database-readiness.js";

export { API_CONTROLLER_TYPES as APP_API_CONTROLLER_TYPES } from "./health/health.contract.js";

@Module({})
export class AppModule {
  static register(dataSource: DataSource): DynamicModule {
    return {
      module: AppModule,
      imports: [
        DatabaseModule.register(dataSource),
        HealthModule.register({
          useFactory: (source: DataSource) =>
            new TypeOrmDatabaseReadiness(source),
          inject: [DataSource],
        }),
      ],
    };
  }
}
