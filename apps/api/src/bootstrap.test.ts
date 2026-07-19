import type { DynamicModule, INestApplication, Type } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import type { DataSource } from "typeorm";
import { describe, expect, it, vi } from "vitest";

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

describe("bootstrap", () => {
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
});
