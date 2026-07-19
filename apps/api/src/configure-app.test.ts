import {
  ConsoleLogger,
  type DynamicModule,
  type INestApplication,
  type Type,
} from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";

import { configureApp, createConfiguredApp } from "./configure-app.js";

function fakeApplication(): INestApplication {
  const app = {
    useLogger: vi.fn(),
    setGlobalPrefix: vi.fn(),
    use: vi.fn(),
    useBodyParser: vi.fn(),
    useGlobalPipes: vi.fn(),
    useGlobalFilters: vi.fn(),
    enableShutdownHooks: vi.fn(),
  };
  return app as unknown as INestApplication;
}

describe("configureApp", () => {
  it("uses structured production logging with configured levels", () => {
    const app = fakeApplication();

    configureApp(app, { nodeEnv: "production", logLevels: ["error"] });

    expect(app.useLogger).toHaveBeenCalledWith(expect.any(ConsoleLogger));
    expect(app.setGlobalPrefix).toHaveBeenCalledWith("api/v1");
    expect(
      (app as INestApplication & { useBodyParser: ReturnType<typeof vi.fn> })
        .useBodyParser,
    ).toHaveBeenCalledWith("json", { limit: "1mb" });
    expect(app.enableShutdownHooks).toHaveBeenCalledTimes(1);
  });

  it("disables structured production log levels when requested", () => {
    const app = fakeApplication();

    configureApp(app, { nodeEnv: "production", logLevels: false });

    expect(app.useLogger).toHaveBeenCalledWith(expect.any(ConsoleLogger));
  });

  it("uses the supplied application factory", async () => {
    const app = fakeApplication();
    const rootModule = class RootModule {};
    const createApplication = vi.fn(
      async (
        _module: Type<unknown> | DynamicModule,
      ): Promise<INestApplication> => app,
    );

    await expect(
      createConfiguredApp(rootModule, {
        nodeEnv: "test",
        logLevels: false,
        createApplication,
      }),
    ).resolves.toBe(app);
    expect(createApplication).toHaveBeenCalledWith(rootModule);
  });
});
