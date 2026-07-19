import type { DataSource } from "typeorm";
import { afterEach, describe, expect, it, vi } from "vitest";

import { DatabaseModule, initializeDataSource } from "./database.module.js";

function source(options: {
  initialized?: boolean;
  initialize: () => Promise<unknown>;
}): DataSource {
  return {
    isInitialized: options.initialized ?? false,
    initialize: vi.fn(options.initialize),
    destroy: vi.fn().mockResolvedValue(undefined),
  } as unknown as DataSource;
}

describe("initializeDataSource", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("uses the default retry delay and destroys a partially initialized source", async () => {
    vi.useFakeTimers();
    const first = source({
      initialized: true,
      initialize: () => Promise.reject(new Error("first attempt")),
    });
    const second = source({ initialize: () => Promise.resolve(undefined) });
    const factory = vi.fn().mockReturnValueOnce(first).mockReturnValue(second);

    const result = initializeDataSource({ env: {}, createDataSource: factory });
    await vi.advanceTimersByTimeAsync(500);

    await expect(result).resolves.toBe(second);
    expect(first.destroy).toHaveBeenCalledTimes(1);
  });

  it("uses the package factory when no override is supplied", async () => {
    await expect(
      initializeDataSource({ env: {}, delay: vi.fn() }),
    ).rejects.toThrow();
  });

  it("normalizes a non-Error failure after the final attempt", async () => {
    await expect(
      initializeDataSource({
        env: {},
        createDataSource: () => {
          throw "connection failed";
        },
        delay: vi.fn(),
      }),
    ).rejects.toThrow("Database initialization failed");
  });
});

describe("DatabaseModule", () => {
  it("does not destroy an already inactive source during shutdown", async () => {
    const dataSource = source({ initialize: () => Promise.resolve(undefined) });

    await new DatabaseModule(dataSource).onApplicationShutdown();

    expect(dataSource.destroy).not.toHaveBeenCalled();
  });
});
