import { describe, expect, it, vi } from "vitest";

import { ApiError } from "./api-error.js";
import { createApiClients } from "./client.js";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("createApiClients", () => {
  it("returns typed readiness data from a successful request", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      jsonResponse({ status: "ok", checks: { database: "up" } }),
    );
    const { fetchClient } = createApiClients("http://localhost", fetchImpl);

    await expect(fetchClient.GET("/api/v1/health/ready")).resolves.toMatchObject({
      data: { status: "ok", checks: { database: "up" } },
    });
    expect(fetchImpl).toHaveBeenCalledWith(
      expect.objectContaining({ url: "http://localhost/api/v1/health/ready" }),
      undefined,
    );
  });

  it("throws a documented HTTP response as an ApiError", async () => {
    const body = { status: "error", checks: { database: "down" } };
    const { fetchClient } = createApiClients(
      "http://localhost",
      vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(body, 503)),
    );

    await expect(fetchClient.GET("/api/v1/health/ready")).rejects.toEqual(
      new ApiError({
        status: 503,
        code: "UPSTREAM_ERROR",
        message: "Request failed",
        body,
      }),
    );
  });

  it("preserves an unexpected HTTP body in the ApiError", async () => {
    const { fetchClient } = createApiClients(
      "http://localhost",
      vi.fn<typeof fetch>().mockResolvedValue(
        new Response("gateway exploded", { status: 502 }),
      ),
    );

    await expect(fetchClient.GET("/api/v1/health/ready")).rejects.toEqual(
      new ApiError({
        status: 502,
        code: "UPSTREAM_ERROR",
        message: "Request failed",
        body: "gateway exploded",
      }),
    );
  });

  it("normalizes an empty HTTP error body to null", async () => {
    const { fetchClient } = createApiClients(
      "http://localhost",
      vi.fn<typeof fetch>().mockResolvedValue(
        new Response(null, { status: 502 }),
      ),
    );

    await expect(fetchClient.GET("/api/v1/health/ready")).rejects.toEqual(
      new ApiError({
        status: 502,
        code: "UPSTREAM_ERROR",
        message: "Request failed",
        body: null,
      }),
    );
  });

  it("normalizes a rejected browser fetch as a network ApiError", async () => {
    const { fetchClient } = createApiClients(
      "http://localhost",
      vi.fn<typeof fetch>().mockRejectedValue(new Error("socket details")),
    );

    await expect(fetchClient.GET("/api/v1/health/ready")).rejects.toEqual(
      new ApiError({
        status: null,
        code: "NETWORK_ERROR",
        message: "Network request failed",
        body: null,
      }),
    );
  });
});
