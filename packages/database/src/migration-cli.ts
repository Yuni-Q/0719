import { spawnSync } from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";

export interface MigrationInvocation {
  executable: string;
  args: string[];
  cwd: string;
}

const migrationNamePattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const commands = new Set(["create", "generate", "run", "show", "revert"]);

export function buildMigrationInvocation(
  command: string,
  args: string[],
  cwd: string,
): MigrationInvocation {
  if (!commands.has(command)) {
    throw new Error(`Unsupported migration command: ${command}`);
  }

  const resolvedCwd = path.resolve(cwd);
  const cliPath = path.join(resolvedCwd, "node_modules/typeorm/cli.js");
  const dataSourcePath = path.join(resolvedCwd, "src/data-source.ts");
  const nodeArgs = ["--import", "tsx", cliPath];

  if (command === "create" || command === "generate") {
    if (args.length !== 1) {
      throw new Error(`${command} requires exactly one name`);
    }

    const name = args[0];
    if (name === undefined || !migrationNamePattern.test(name)) {
      throw new Error("Migration name must be kebab-case");
    }

    const migrationPath = path.join(resolvedCwd, "src/migrations", name);
    nodeArgs.push(`migration:${command}`, migrationPath);
    if (command === "generate") nodeArgs.push("-d", dataSourcePath);
  } else {
    if (args.length !== 0) {
      throw new Error(`${command} does not accept positional arguments`);
    }

    nodeArgs.push(`migration:${command}`, "-d", dataSourcePath);
  }

  return { executable: process.execPath, args: nodeArgs, cwd: resolvedCwd };
}

export function main(
  argv: string[] = process.argv.slice(2),
  cwd: string = process.cwd(),
): number {
  const [command = "", ...args] = argv;
  const invocation = buildMigrationInvocation(command, args, cwd);
  const result = spawnSync(invocation.executable, invocation.args, {
    cwd: invocation.cwd,
    stdio: "inherit",
    env: process.env,
  });

  return result.status ?? 1;
}

const entrypoint = process.argv[1];
/* v8 ignore next 7 -- executable entrypoint delegates to the tested main function */
if (
  entrypoint !== undefined &&
  import.meta.url === pathToFileURL(entrypoint).href
) {
  process.exitCode = main();
}
