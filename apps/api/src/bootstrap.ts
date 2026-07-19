import type { DynamicModule, INestApplication, Type } from "@nestjs/common";

import { AppModule } from "./app.module.js";
import {
  createConfiguredApp,
  type CreateConfiguredAppOptions,
} from "./configure-app.js";
import {
  initializeDataSource,
  type DataSourceFactory,
  type RetryDelay,
} from "./database/database.module.js";
import { parseRuntimeEnvironment } from "./config/runtime-env.js";

export type ConfiguredApplicationFactory = (
  rootModule: Type<unknown> | DynamicModule,
  options: CreateConfiguredAppOptions,
) => Promise<INestApplication>;

export interface BootstrapOptions {
  env?: NodeJS.ProcessEnv;
  createDataSource?: DataSourceFactory;
  delay?: RetryDelay;
  createConfiguredApplication?: ConfiguredApplicationFactory;
}

export async function bootstrap(
  options: BootstrapOptions = {},
): Promise<INestApplication> {
  const env = options.env ?? process.env;
  const runtime = parseRuntimeEnvironment(env);
  const dataSource = await initializeDataSource({
    env,
    ...(options.createDataSource === undefined
      ? {}
      : { createDataSource: options.createDataSource }),
    ...(options.delay === undefined ? {} : { delay: options.delay }),
  });
  const applicationFactory =
    options.createConfiguredApplication ?? createConfiguredApp;
  let app: INestApplication | undefined;

  try {
    app = await applicationFactory(AppModule.register(dataSource), {
      nodeEnv: runtime.nodeEnv,
      logLevels: runtime.logLevels,
    });
    await app.listen(runtime.port, runtime.host);
    return app;
  } catch (error) {
    if (app !== undefined) {
      await app.close();
    } else if (dataSource.isInitialized) {
      await dataSource.destroy();
    }
    throw error;
  }
}
