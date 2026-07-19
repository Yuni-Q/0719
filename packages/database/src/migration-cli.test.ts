import path from "node:path";
import { spawnSync } from "node:child_process";

import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("node:child_process", () => ({ spawnSync: vi.fn() }));

import * as migrationCli from "./migration-cli.js";

interface MigrationInvocation {
  executable: string;
  args: string[];
  cwd: string;
}

type MigrationCliModule = {
  buildMigrationInvocation?: (
    command: string,
    args: string[],
    cwd: string,
  ) => MigrationInvocation;
  main?: (argv?: string[], cwd?: string) => number;
};

const buildMigrationInvocation = (migrationCli as MigrationCliModule)
  .buildMigrationInvocation;
const main = (migrationCli as MigrationCliModule).main;
const cwd = path.join(path.sep, "workspace", "packages", "database");
const cliPath = path.join(cwd, "node_modules/typeorm/cli.js");
const dataSourcePath = path.join(cwd, "src/data-source.ts");

afterEach(() => {
  vi.mocked(spawnSync).mockReset();
});

function requireBuilder() {
  expect(buildMigrationInvocation).toBeTypeOf("function");
  return buildMigrationInvocation;
}

describe("buildMigrationInvocation", () => {
  it("resolves a relative working directory before building paths", () => {
    const builder = requireBuilder();
    if (builder === undefined) return;
    const relativeCwd = path.join("packages", "database");
    const resolvedCwd = path.resolve(relativeCwd);

    expect(builder("generate", ["add-users"], relativeCwd)).toEqual({
      executable: process.execPath,
      args: [
        "--import",
        "tsx",
        path.join(resolvedCwd, "node_modules/typeorm/cli.js"),
        "migration:generate",
        path.join(resolvedCwd, "src/migrations/add-users"),
        "-d",
        path.join(resolvedCwd, "src/data-source.ts"),
      ],
      cwd: resolvedCwd,
    });
  });

  it.each([
    [
      "create",
      ["add-users"],
      [
        "--import",
        "tsx",
        cliPath,
        "migration:create",
        path.join(cwd, "src/migrations/add-users"),
      ],
    ],
    [
      "generate",
      ["add-users"],
      [
        "--import",
        "tsx",
        cliPath,
        "migration:generate",
        path.join(cwd, "src/migrations/add-users"),
        "-d",
        dataSourcePath,
      ],
    ],
    [
      "run",
      [],
      [
        "--import",
        "tsx",
        cliPath,
        "migration:run",
        "-d",
        dataSourcePath,
      ],
    ],
    [
      "show",
      [],
      [
        "--import",
        "tsx",
        cliPath,
        "migration:show",
        "-d",
        dataSourcePath,
      ],
    ],
    [
      "revert",
      [],
      [
        "--import",
        "tsx",
        cliPath,
        "migration:revert",
        "-d",
        dataSourcePath,
      ],
    ],
  ])("builds exact TypeORM arguments for %s", (command, args, expectedArgs) => {
    const builder = requireBuilder();
    if (builder === undefined) return;

    expect(builder(command, args, cwd)).toEqual({
      executable: process.execPath,
      args: expectedArgs,
      cwd,
    });
  });

  it.each(["create", "generate"])("requires one name for %s", (command) => {
    const builder = requireBuilder();
    if (builder === undefined) return;

    expect(() => builder(command, [], cwd)).toThrow(/name/);
    expect(() => builder(command, ["one", "two"], cwd)).toThrow(/one name/);
  });

  it.each(["CreateUsers", "create_users", "create users", "-create"])(
    "rejects non-kebab-case migration name %s",
    (name) => {
      const builder = requireBuilder();
      if (builder === undefined) return;

      expect(() => builder("create", [name], cwd)).toThrow(/kebab-case/);
    },
  );

  it.each(["run", "show", "revert"])(
    "rejects positional arguments for %s",
    (command) => {
      const builder = requireBuilder();
      if (builder === undefined) return;

      expect(() => builder(command, ["unexpected"], cwd)).toThrow(/arguments/);
    },
  );

  it("rejects unsupported public commands", () => {
    const builder = requireBuilder();
    if (builder === undefined) return;

    expect(() => builder("drop", [], cwd)).toThrow(/Unsupported/);
  });
});

describe("main", () => {
  it("returns a non-zero child status unchanged", () => {
    expect(main).toBeTypeOf("function");
    if (main === undefined) return;
    vi.mocked(spawnSync).mockReturnValue({ status: 7 } as ReturnType<
      typeof spawnSync
    >);

    expect(main(["run"], cwd)).toBe(7);
    expect(spawnSync).toHaveBeenCalledWith(
      process.execPath,
      [
        "--import",
        "tsx",
        cliPath,
        "migration:run",
        "-d",
        dataSourcePath,
      ],
      { cwd, stdio: "inherit", env: process.env },
    );
  });

  it("uses status 1 when the child has no status", () => {
    expect(main).toBeTypeOf("function");
    if (main === undefined) return;
    vi.mocked(spawnSync).mockReturnValue({ status: null } as ReturnType<
      typeof spawnSync
    >);

    expect(main(["show"], cwd)).toBe(1);
  });
});
