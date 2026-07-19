import {
  Inject,
  Module,
  type DynamicModule,
  type OnApplicationShutdown,
} from "@nestjs/common";
import { createAppDataSource } from "@project0719/database";
import { DataSource } from "typeorm";

export type DataSourceFactory = (env: NodeJS.ProcessEnv) => DataSource;
export type RetryDelay = (milliseconds: number) => Promise<void>;

export interface InitializeDataSourceOptions {
  env: NodeJS.ProcessEnv;
  createDataSource?: DataSourceFactory;
  delay?: RetryDelay;
}

const MAX_INITIALIZATION_ATTEMPTS = 3;
const RETRY_DELAY_MS = 500;

const defaultDelay: RetryDelay = async (milliseconds) => {
  await new Promise<void>((resolve) => setTimeout(resolve, milliseconds));
};

export async function initializeDataSource(
  options: InitializeDataSourceOptions,
): Promise<DataSource> {
  const factory = options.createDataSource ?? createAppDataSource;
  const delay = options.delay ?? defaultDelay;
  let lastFailure: unknown;

  for (let attempt = 1; attempt <= MAX_INITIALIZATION_ATTEMPTS; attempt += 1) {
    let source: DataSource | undefined;
    try {
      source = factory(options.env);
      await source.initialize();
      return source;
    } catch (error) {
      lastFailure = error;
      if (source?.isInitialized === true) await source.destroy();
      if (attempt < MAX_INITIALIZATION_ATTEMPTS) {
        await delay(RETRY_DELAY_MS);
      }
    }
  }

  throw lastFailure instanceof Error
    ? lastFailure
    : new Error("Database initialization failed");
}

@Module({})
export class DatabaseModule implements OnApplicationShutdown {
  constructor(@Inject(DataSource) private readonly dataSource: DataSource) {}

  static register(dataSource: DataSource): DynamicModule {
    return {
      global: true,
      module: DatabaseModule,
      providers: [{ provide: DataSource, useValue: dataSource }],
      exports: [DataSource],
    };
  }

  async onApplicationShutdown(): Promise<void> {
    if (this.dataSource.isInitialized) await this.dataSource.destroy();
  }
}
