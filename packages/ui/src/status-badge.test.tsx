import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { StatusBadge } from "./status-badge.js";

afterEach(cleanup);

describe("StatusBadge", () => {
  it.each([
    ["loading", "Checking API"],
    ["healthy", "API healthy"],
    ["unavailable", "API unavailable"],
  ] as const)("renders the %s semantic status", (variant, text) => {
    render(<StatusBadge variant={variant} />);

    expect(screen.getByRole("status").textContent).toBe(text);
  });
});
