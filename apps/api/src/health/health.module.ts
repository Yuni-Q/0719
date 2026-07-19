import type {
  ClassProvider,
  ExistingProvider,
  FactoryProvider,
  ValueProvider,
} from "@nestjs/common";
import { Module, type DynamicModule } from "@nestjs/common";

import { DATABASE_READINESS } from "../database/database.tokens.js";
import { API_CONTROLLER_TYPES } from "./health.contract.js";
import type { DatabaseReadiness } from "./typeorm-database-readiness.js";

export type DatabaseReadinessProvider =
  | Omit<ClassProvider<DatabaseReadiness>, "provide">
  | Omit<ValueProvider<DatabaseReadiness>, "provide">
  | Omit<FactoryProvider<DatabaseReadiness>, "provide">
  | Omit<ExistingProvider<DatabaseReadiness>, "provide">;

@Module({})
export class HealthModule {
  static register(provider: DatabaseReadinessProvider): DynamicModule {
    return {
      module: HealthModule,
      controllers: [...API_CONTROLLER_TYPES],
      providers: [{ provide: DATABASE_READINESS, ...provider }],
    };
  }
}
