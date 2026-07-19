import { describe, expect, it } from "vitest";

import {
  hasConsumerRestart,
  listOwnedProcessTree,
} from "./smoke-dev-watch-helpers.mjs";

describe("hasConsumerRestart", () => {
  it("recognizes Turbo force execution as a dependent consumer restart", () => {
    expect(
      hasConsumerRestart(
        "@project0719/api:dev: cache bypass, force executing 90f9803ee6af458d\n",
        "@project0719/api:dev",
      ),
    ).toBe(true);
  });

  it("does not accept unrelated consumer output", () => {
    expect(
      hasConsumerRestart(
        "@project0719/web:dev: cache bypass, force executing abc123\n",
        "@project0719/api:dev",
      ),
    ).toBe(false);
  });
});

describe("listOwnedProcessTree", () => {
  it("returns descendants before the owned parent across nested process groups", () => {
    const processTable = `
      54339 1
      54384 54339
      54390 54384
      60000 1
    `;

    expect(listOwnedProcessTree(54339, processTable)).toEqual([
      54390,
      54384,
      54339,
    ]);
  });
});
