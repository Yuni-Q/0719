import { describe, expect, it } from "vitest";

import { APP_API_CONTROLLER_TYPES } from "../app.module.js";
import { CONTRACT_API_CONTROLLER_TYPES } from "../contract-app.module.js";
import { API_CONTROLLER_TYPES } from "../health/health.contract.js";

describe("runtime and contract controller parity", () => {
  it("uses the same controller list in both compositions", () => {
    expect(APP_API_CONTROLLER_TYPES).toBe(API_CONTROLLER_TYPES);
    expect(CONTRACT_API_CONTROLLER_TYPES).toBe(API_CONTROLLER_TYPES);
  });
});
