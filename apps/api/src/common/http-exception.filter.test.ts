import type { ArgumentsHost, LoggerService } from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";

import { HttpExceptionFilter } from "./http-exception.filter.js";

describe("HttpExceptionFilter", () => {
  it("maps an unexpected production failure without leaking sensitive details", () => {
    const status = vi.fn().mockReturnThis();
    const json = vi.fn();
    const logger: LoggerService = {
      log: vi.fn(),
      error: vi.fn(),
      warn: vi.fn(),
    };
    const host = {
      switchToHttp: () => ({
        getResponse: () => ({ status, json }),
        getRequest: () => ({ method: "GET", url: "/health?url=secret" }),
      }),
    } as unknown as ArgumentsHost;

    new HttpExceptionFilter(logger).catch(
      new Error("SELECT * FROM users at postgresql://user:pass@db/internal"),
      host,
    );

    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith({
      statusCode: 500,
      code: "INTERNAL_ERROR",
      message: "Internal server error",
    });
    expect(JSON.stringify(vi.mocked(logger.error).mock.calls)).not.toContain(
      "postgresql",
    );
    expect(JSON.stringify(vi.mocked(logger.error).mock.calls)).not.toContain(
      "SELECT",
    );
    expect(JSON.stringify(vi.mocked(logger.error).mock.calls)).not.toContain(
      "secret",
    );
  });
});
