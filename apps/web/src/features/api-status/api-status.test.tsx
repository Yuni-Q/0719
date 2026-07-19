import { createTestQueryClient } from "@project0719/testing";
import { notifyManager, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiStatus, type ApiStatusQueryClient } from "./api-status.js";

beforeEach(() => {
  notifyManager.setScheduler((callback) => callback());
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  notifyManager.setScheduler((callback) => setTimeout(callback, 0));
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

function queryClientWith(queryFn: () => Promise<unknown>): ApiStatusQueryClient {
  return {
    queryOptions: vi.fn(() => ({
      queryKey: ["get", "/api/v1/health/ready"] as const,
      queryFn,
    })),
  } as unknown as ApiStatusQueryClient;
}

function renderStatus(client: ApiStatusQueryClient) {
  const queryClient = createTestQueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <ApiStatus client={client} />
    </QueryClientProvider>,
  );
}

describe("ApiStatus", () => {
  it("moves from loading to healthy", async () => {
    const request = deferred<{
      status: "ok";
      checks: { database: "up" };
    }>();
    renderStatus(queryClientWith(() => request.promise));

    expect(screen.getByRole("status").textContent).toBe("Checking API");
    request.resolve({ status: "ok", checks: { database: "up" } });

    expect(await screen.findByText("API healthy")).toBeDefined();
  });

  it("waits 500 ms and retries exactly once before recovering", async () => {
    vi.useFakeTimers();
    const queryFn = vi
      .fn<() => Promise<unknown>>()
      .mockRejectedValueOnce(new Error("unavailable"))
      .mockResolvedValue({ status: "ok", checks: { database: "up" } });
    renderStatus(queryClientWith(queryFn));

    await act(async () => Promise.resolve());
    expect(queryFn).toHaveBeenCalledTimes(1);
    await act(async () => vi.advanceTimersByTimeAsync(499));
    expect(queryFn).toHaveBeenCalledTimes(1);
    await act(async () => vi.advanceTimersByTimeAsync(1));
    await act(async () => Promise.resolve());
    expect(queryFn).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("status").textContent).toBe("API healthy");
  });

  it("shows unavailable after retry exhaustion and recovers after manual retry", async () => {
    vi.useFakeTimers();
    const recovery = deferred<unknown>();
    const queryFn = vi
      .fn<() => Promise<unknown>>()
      .mockRejectedValueOnce(new Error("first"))
      .mockRejectedValueOnce(new Error("second"))
      .mockImplementationOnce(() => recovery.promise);
    renderStatus(queryClientWith(queryFn));

    await act(async () => Promise.resolve());
    await act(async () => vi.advanceTimersByTimeAsync(500));
    await act(async () => Promise.resolve());
    expect(screen.getByRole("status").textContent).toBe("API unavailable");

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(screen.getByRole("status").textContent).toBe("Checking API");

    recovery.resolve({ status: "ok", checks: { database: "up" } });
    await act(async () => Promise.resolve());
    expect(screen.getByRole("status").textContent).toBe("API healthy");
  });
});
