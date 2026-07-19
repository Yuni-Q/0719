import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { Surface } from "./surface.js";

afterEach(cleanup);

describe("Surface", () => {
  it("renders the requested heading and children", () => {
    render(<Surface heading="Service status">Current state</Surface>);

    expect(screen.getByRole("heading", { name: "Service status" })).toBeDefined();
    expect(screen.getByText("Current state")).toBeDefined();
  });
});
