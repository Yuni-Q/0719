import { describe, expect, it } from "vitest";

import { assertOwnedProjectName } from "../e2e/database-control.js";

describe("assertOwnedProjectName", () => {
  it("accepts only harness-owned project names", () => {
    expect(() => assertOwnedProjectName("project0719-e2e-123-456")).not.toThrow();
    expect(() => assertOwnedProjectName("project0719")).toThrow(/unowned/);
    expect(() => assertOwnedProjectName("project0719-e2e-attacker")).toThrow(
      /unowned/,
    );
  });
});
