// @vitest-environment node

import { describe, expect, it, vi } from "vitest";

import { proxyRequest } from "./proxy.js";

function dependencies(fetchImpl: typeof fetch, apiUrl = "http://api.internal:4000") {
  return {
    fetchImpl,
    getApiInternalUrl: () => apiUrl,
  };
}

async function expectUnavailable(responsePromise: Promise<Response>) {
  const response = await responsePromise;
  expect(response.status).toBe(502);
  await expect(response.json()).resolves.toEqual({
    statusCode: 502,
    code: "UPSTREAM_UNAVAILABLE",
    message: "API unavailable",
  });
}

describe("proxyRequest", () => {
  it("preserves path and query while forwarding only allowed request headers", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      new Response("ok", {
        headers: {
          "cache-control": "no-store",
          "content-type": "text/plain",
          "set-cookie": "secret=1",
          "x-internal": "hidden",
        },
      }),
    );
    const request = new Request("http://localhost/api/health/ready?detail=1", {
      headers: {
        accept: "application/json",
        authorization: "Bearer secret",
        connection: "keep-alive",
        cookie: "session=secret",
        forwarded: "for=attacker",
        "x-forwarded-for": "127.0.0.1",
      },
    });

    const response = await proxyRequest(
      request,
      ["v1", "health", "ready"],
      dependencies(fetchImpl),
    );

    const [url, init] = fetchImpl.mock.calls[0] ?? [];
    expect(url).toEqual(
      new URL("http://api.internal:4000/api/v1/health/ready?detail=1"),
    );
    expect(init?.method).toBe("GET");
    expect(init?.body).toBeUndefined();
    expect(Object.fromEntries(new Headers(init?.headers).entries())).toEqual({
      accept: "application/json",
    });
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("content-type")).toBe("text/plain");
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(response.headers.get("x-internal")).toBeNull();
  });

  it("forwards a non-GET body and its content type", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(new Response(null));
    const request = new Request("http://localhost/api/items", {
      method: "POST",
      body: JSON.stringify({ name: "test" }),
      headers: { "content-type": "application/json" },
    });

    await proxyRequest(request, ["v1", "items"], dependencies(fetchImpl));

    const init = fetchImpl.mock.calls[0]?.[1];
    expect(init?.method).toBe("POST");
    expect(new TextDecoder().decode(init?.body as ArrayBuffer)).toBe(
      JSON.stringify({ name: "test" }),
    );
    expect(new Headers(init?.headers).get("content-type")).toBe("application/json");
  });

  it("redacts malformed upstream URLs and transport failures", async () => {
    await expectUnavailable(
      proxyRequest(
        new Request("http://localhost/api/health"),
        ["v1", "health"],
        dependencies(vi.fn<typeof fetch>(), "not a url"),
      ),
    );
    await expectUnavailable(
      proxyRequest(
        new Request("http://localhost/api/health"),
        ["v1", "health"],
        dependencies(
          vi.fn<typeof fetch>().mockRejectedValue(new Error("api.internal secret")),
        ),
      ),
    );
  });

  it("aborts a stalled upstream request after one second", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockImplementation((_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(new Error("Request aborted"));
        });
      }),
    );
    const startedAt = performance.now();

    await expectUnavailable(
      proxyRequest(
        new Request("http://localhost/api/health"),
        ["v1", "health"],
        dependencies(fetchImpl),
      ),
    );

    expect(performance.now() - startedAt).toBeLessThan(1_200);
  });
});
