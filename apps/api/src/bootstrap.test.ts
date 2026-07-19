import type { DynamicModule, INestApplication, Type } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { createServer } from "node:net";
import type { DataSource } from "typeorm";
import { afterEach, describe, expect, it, vi } from "vitest";

import { bootstrap } from "./bootstrap.js";

interface FakeDataSource extends DataSource {
  isInitialized: boolean;
}

function failingDataSource(): DataSource {
  return {
    isInitialized: false,
    initialize: vi.fn().mockRejectedValue(new Error("connection failed")),
    destroy: vi.fn(),
  } as unknown as DataSource;
}

function initializedDataSource(): FakeDataSource {
  return {
    isInitialized: false,
    initialize: vi.fn(async function (this: FakeDataSource) {
      this.isInitialized = true;
      return this;
    }),
    destroy: vi.fn(async function (this: FakeDataSource) {
      this.isInitialized = false;
    }),
    query: vi.fn().mockResolvedValue([{ one: 1 }]),
  } as unknown as FakeDataSource;
}

async function availablePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new Error("Expected a TCP address");
  }
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error === undefined ? resolve() : reject(error))),
  );
  return address.port;
}

describe("bootstrap", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("makes exactly three initialization attempts with two 500 ms delays and never listens", async () => {
    const createDataSource = vi.fn(() => failingDataSource());
    const delay = vi.fn().mockResolvedValue(undefined);
    const listen = vi.fn();
    const createConfiguredApplication = vi.fn().mockResolvedValue({ listen });

    await expect(
      bootstrap({
        env: {},
        createDataSource,
        delay,
        createConfiguredApplication,
      }),
    ).rejects.toThrow("connection failed");

    expect(createDataSource).toHaveBeenCalledTimes(3);
    expect(delay.mock.calls).toEqual([[500], [500]]);
    expect(createConfiguredApplication).not.toHaveBeenCalled();
    expect(listen).not.toHaveBeenCalled();
  });

  it("listens only after initialization and destroys the source on shutdown", async () => {
    const events: string[] = [];
    const source = {
      isInitialized: false,
      initialize: vi.fn(async function (this: FakeDataSource) {
        events.push("initialize");
        this.isInitialized = true;
        return this;
      }),
      destroy: vi.fn(async function (this: FakeDataSource) {
        events.push("destroy");
        this.isInitialized = false;
      }),
    } as unknown as FakeDataSource;
    const listen = vi.fn(async () => {
      events.push("listen");
    });

    const createConfiguredApplication = vi.fn(
      async (
        rootModule: Type<unknown> | DynamicModule,
      ): Promise<INestApplication> => {
        const module = await Test.createTestingModule({
          imports: [rootModule],
        }).compile();
        const app = module.createNestApplication();
        await app.init();
        app.listen = listen as INestApplication["listen"];
        return app;
      },
    );

    const app = await bootstrap({
      env: {},
      createDataSource: () => source,
      delay: vi.fn(),
      createConfiguredApplication,
    });

    expect(events).toEqual(["initialize", "listen"]);
    expect(listen).toHaveBeenCalledWith(4000, "0.0.0.0");

    await app.close();
    expect(source.destroy).toHaveBeenCalledTimes(1);
    expect(events).toEqual(["initialize", "listen", "destroy"]);
  });

  it("closes an application when listening fails", async () => {
    const source = initializedDataSource();
    const close = vi.fn().mockResolvedValue(undefined);

    await expect(
      bootstrap({
        env: {},
        createDataSource: () => source,
        delay: vi.fn(),
        createConfiguredApplication: vi.fn().mockResolvedValue({
          listen: vi.fn().mockRejectedValue(new Error("listen failed")),
          close,
        }),
      }),
    ).rejects.toThrow("listen failed");

    expect(close).toHaveBeenCalledTimes(1);
  });

  it("destroys the source when application creation fails", async () => {
    const source = initializedDataSource();

    await expect(
      bootstrap({
        env: {},
        createDataSource: () => source,
        delay: vi.fn(),
        createConfiguredApplication: vi
          .fn()
          .mockRejectedValue(new Error("application failed")),
      }),
    ).rejects.toThrow("application failed");

    expect(source.destroy).toHaveBeenCalledTimes(1);
  });

  it("leaves an inactive source untouched when application creation fails", async () => {
    const source = {
      isInitialized: false,
      initialize: vi.fn().mockResolvedValue(undefined),
      destroy: vi.fn().mockResolvedValue(undefined),
    } as unknown as DataSource;

    await expect(
      bootstrap({
        env: {},
        createDataSource: () => source,
        delay: vi.fn(),
        createConfiguredApplication: vi
          .fn()
          .mockRejectedValue(new Error("application failed")),
      }),
    ).rejects.toThrow("application failed");

    expect(source.destroy).not.toHaveBeenCalled();
  });

  it("uses the default configured application factory", async () => {
    const source = initializedDataSource();
    const port = await availablePort();

    const app = await bootstrap({
      env: { API_HOST: "127.0.0.1", API_PORT: String(port) },
      createDataSource: () => source,
    });

    await app.close();
    expect(source.destroy).toHaveBeenCalledTimes(1);
  });

  it("uses process defaults when called without options", async () => {
    vi.useFakeTimers();
    const originalDatabaseUrl = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL;

    try {
      const result = bootstrap();
      const rejection = expect(result).rejects.toThrow();
      await vi.advanceTimersByTimeAsync(1_000);
      await rejection;
    } finally {
      if (originalDatabaseUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = originalDatabaseUrl;
    }
  });
});
