import { render, screen } from "@testing-library/react";
import { useQueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";

import { QueryProvider } from "./query-provider.js";

function Consumer() {
  const client = useQueryClient();
  return (
    <span>
      {String(client.getDefaultOptions().queries?.refetchOnWindowFocus)}
    </span>
  );
}

describe("QueryProvider", () => {
  it("provides a stable client with window-focus refetching disabled", () => {
    const { rerender } = render(
      <QueryProvider>
        <Consumer />
      </QueryProvider>,
    );

    expect(screen.getByText("false")).toBeInTheDocument();

    rerender(
      <QueryProvider>
        <Consumer />
      </QueryProvider>,
    );
    expect(screen.getByText("false")).toBeInTheDocument();
  });
});
