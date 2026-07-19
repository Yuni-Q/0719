import {
  ConsoleLogger,
  type DynamicModule,
  type INestApplication,
  type LogLevel,
  type Type,
  ValidationPipe,
} from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import helmet from "helmet";

import { HttpExceptionFilter } from "./common/http-exception.filter.js";

export interface ConfigureAppOptions {
  nodeEnv: "development" | "test" | "production";
  logLevels: LogLevel[] | false;
}

export interface CreateConfiguredAppOptions extends ConfigureAppOptions {
  createApplication?: (
    rootModule: Type<unknown> | DynamicModule,
  ) => Promise<INestApplication>;
}

interface BodyParserApplication extends INestApplication {
  useBodyParser(type: "json", options: { limit: string }): this;
}

export function configureApp(
  app: INestApplication,
  options: ConfigureAppOptions,
): void {
  if (options.nodeEnv === "production") {
    app.useLogger(
      new ConsoleLogger({
        json: true,
        ...(options.logLevels === false
          ? { logLevels: [] }
          : { logLevels: options.logLevels }),
      }),
    );
  } else {
    app.useLogger(options.logLevels);
  }

  app.setGlobalPrefix("api/v1");
  app.use(helmet());
  (app as BodyParserApplication).useBodyParser("json", { limit: "1mb" });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new HttpExceptionFilter());
  app.enableShutdownHooks();
}

export async function createConfiguredApp(
  rootModule: Type<unknown> | DynamicModule,
  options: CreateConfiguredAppOptions,
): Promise<INestApplication> {
  const app =
    options.createApplication === undefined
      ? await NestFactory.create(rootModule, { bufferLogs: true })
      : await options.createApplication(rootModule);
  configureApp(app, options);
  return app;
}
