import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import type { ComponentType, PropsWithChildren } from "react";
import { describe, expect, it } from "vitest";

import * as testing from "./index.js";

type TestingModule = {
  createTestQueryClient?: () => QueryClient;
  TestQueryClientProvider?: ComponentType<
    PropsWithChildren<{ client?: QueryClient }>
  >;
};

const createTestQueryClient = (testing as TestingModule).createTestQueryClient;
const TestQueryClientProvider = (testing as TestingModule)
  .TestQueryClientProvider;

function QueryClientProbe() {
  const client = useQueryClient();

  return <output>{String(client.getDefaultOptions().queries?.retry)}</output>;
}

function QueryClientIdentityProbe({ expected }: { expected: QueryClient }) {
  return (
    <output data-testid="client-match">
      {String(useQueryClient() === expected)}
    </output>
  );
}

function QueryClientCapture({
  capture,
}: {
  capture: { current: QueryClient | undefined };
}) {
  capture.current = useQueryClient();

  return null;
}

describe("createTestQueryClient", () => {
  it("disables retries and garbage collection", () => {
    expect(createTestQueryClient).toBeTypeOf("function");
    if (createTestQueryClient === undefined) return;

    const options = createTestQueryClient().getDefaultOptions();

    expect(options.queries).toMatchObject({ retry: false, gcTime: Infinity });
    expect(options.mutations).toMatchObject({ retry: false, gcTime: Infinity });
  });

  it("returns a fresh client for each call", () => {
    expect(createTestQueryClient).toBeTypeOf("function");
    if (createTestQueryClient === undefined) return;

    expect(createTestQueryClient()).not.toBe(createTestQueryClient());
  });
});

describe("TestQueryClientProvider", () => {
  it("provides the supplied query client", () => {
    expect(TestQueryClientProvider).toBeTypeOf("function");
    if (
      TestQueryClientProvider === undefined ||
      createTestQueryClient === undefined
    ) {
      return;
    }

    render(
      <TestQueryClientProvider client={createTestQueryClient()}>
        <QueryClientProbe />
      </TestQueryClientProvider>,
    );

    expect(screen.getByText("false")).toBeDefined();
  });

  it("provides a new supplied client after rerender", () => {
    expect(TestQueryClientProvider).toBeTypeOf("function");
    if (
      TestQueryClientProvider === undefined ||
      createTestQueryClient === undefined
    ) {
      return;
    }
    const clientA = createTestQueryClient();
    const clientB = createTestQueryClient();
    const view = render(
      <TestQueryClientProvider client={clientA}>
        <QueryClientIdentityProbe expected={clientA} />
      </TestQueryClientProvider>,
    );

    view.rerender(
      <TestQueryClientProvider client={clientB}>
        <QueryClientIdentityProbe expected={clientB} />
      </TestQueryClientProvider>,
    );

    expect(screen.getByTestId("client-match").textContent).toBe("true");
  });

  it("keeps the fallback client stable after rerender", () => {
    expect(TestQueryClientProvider).toBeTypeOf("function");
    if (TestQueryClientProvider === undefined) return;
    const capture: { current: QueryClient | undefined } = {
      current: undefined,
    };
    const view = render(
      <TestQueryClientProvider>
        <QueryClientCapture capture={capture} />
      </TestQueryClientProvider>,
    );
    const firstClient = capture.current;

    expect(firstClient).toBeDefined();

    view.rerender(
      <TestQueryClientProvider>
        <QueryClientCapture capture={capture} />
      </TestQueryClientProvider>,
    );

    expect(capture.current).toBe(firstClient);
  });
});
