import { describe, expect, it } from "vitest";

import { parseRuntimeEnvironment } from "./runtime-env.js";

describe("parseRuntimeEnvironment", () => {
  it("applies the API runtime defaults", () => {
    expect(parseRuntimeEnvironment({})).toEqual({
      nodeEnv: "development",
      host: "0.0.0.0",
      port: 4000,
      logLevels: ["log", "warn", "error"],
    });
  });

  it.each(["0", "65536", "not-a-port"]) (
    "rejects the invalid API port %s",
    (port) => {
      expect(() => parseRuntimeEnvironment({ API_PORT: port })).toThrow();
    },
  );

  it.each(["info", "log,trace", "log,"]) (
    "rejects the invalid log level list %s",
    (logLevel) => {
      expect(() => parseRuntimeEnvironment({ LOG_LEVEL: logLevel })).toThrow();
    },
  );
});
