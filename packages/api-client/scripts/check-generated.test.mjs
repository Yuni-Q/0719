import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import {
  assertCleanScopedStatus,
  assertGeneratedArtifactsMatch,
} from "./check-generated.mjs";

const temporaryDirectories = [];

afterEach(async () => {
  await Promise.all(
    temporaryDirectories.splice(0).map((directory) =>
      rm(directory, { force: true, recursive: true }),
    ),
  );
});

async function createFixture() {
  const root = await mkdtemp(join(tmpdir(), "project0719-drift-test-"));
  temporaryDirectories.push(root);
  const committed = join(root, "committed");
  const generated = join(root, "generated");
  for (const directory of [committed, generated]) {
    await mkdir(join(directory, "openapi"), { recursive: true });
    await mkdir(join(directory, "src/generated"), { recursive: true });
    await writeFile(join(directory, "openapi/openapi.json"), "contract\n");
    await writeFile(join(directory, "src/generated/schema.ts"), "types\n");
  }
  return { committed, generated };
}

describe("generated artifact drift checks", () => {
  it("accepts identical expected files", async () => {
    const fixture = await createFixture();
    await expect(
      assertGeneratedArtifactsMatch(fixture.committed, fixture.generated),
    ).resolves.toBeUndefined();
  });

  it("rejects changed bytes", async () => {
    const fixture = await createFixture();
    await writeFile(join(fixture.generated, "src/generated/schema.ts"), "drift\n");

    await expect(
      assertGeneratedArtifactsMatch(fixture.committed, fixture.generated),
    ).rejects.toThrow(/schema\.ts differs/);
  });

  it("rejects missing or extra scoped files", async () => {
    const fixture = await createFixture();
    await writeFile(join(fixture.generated, "openapi/extra.json"), "extra\n");

    await expect(
      assertGeneratedArtifactsMatch(fixture.committed, fixture.generated),
    ).rejects.toThrow(/file list differs/);
  });

  it("rejects untracked or unstaged generated files", () => {
    expect(() => assertCleanScopedStatus("?? openapi/openapi.json\n")).toThrow(
      /uncommitted generated artifacts/,
    );
    expect(() => assertCleanScopedStatus(" M src/generated/schema.ts\n")).toThrow(
      /uncommitted generated artifacts/,
    );
    expect(() => assertCleanScopedStatus("A  openapi/openapi.json\n")).not.toThrow();
  });
});
