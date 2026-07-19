import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

import { readE2EState } from "./state.js";

const repositoryRoot = resolve(import.meta.dirname, "..");
const projectNamePattern = /^project0719-e2e-\d+-\d+$/;

export function assertOwnedProjectName(projectName: string): void {
  if (!projectNamePattern.test(projectName)) {
    throw new Error(`Refusing to control unowned Compose project: ${projectName}`);
  }
}

function composeCommand(): { command: string; prefix: string[] } {
  const plugin = spawnSync("docker", ["compose", "version"], { stdio: "ignore" });
  return plugin.status === 0
    ? { command: "docker", prefix: ["compose"] }
    : { command: "docker-compose", prefix: [] };
}

export function runCompose(
  projectName: string,
  port: number,
  arguments_: string[],
): void {
  assertOwnedProjectName(projectName);
  const compose = composeCommand();
  const result = spawnSync(
    compose.command,
    [
      ...compose.prefix,
      "-p",
      projectName,
      "--profile",
      "test",
      ...arguments_,
    ],
    {
      cwd: repositoryRoot,
      env: { ...process.env, TEST_POSTGRES_PORT: String(port) },
      stdio: "inherit",
    },
  );
  if (result.status !== 0) {
    throw new Error(`Compose command failed: ${arguments_.join(" ")}`);
  }
}

export async function stopDatabase(): Promise<void> {
  const state = await readE2EState();
  runCompose(state.projectName, state.port, ["stop", "postgres-test"]);
}

export async function startDatabase(): Promise<void> {
  const state = await readE2EState();
  runCompose(state.projectName, state.port, [
    "up",
    "-d",
    "--wait",
    "postgres-test",
  ]);
}

export function assertNoProjectContainers(projectName: string): void {
  assertOwnedProjectName(projectName);
  const result = spawnSync(
    "docker",
    [
      "ps",
      "-a",
      "--filter",
      `label=com.docker.compose.project=${projectName}`,
      "--format",
      "{{.ID}}",
    ],
    { encoding: "utf8" },
  );
  if (result.status !== 0 || result.stdout.trim().length > 0) {
    throw new Error(`Compose project ${projectName} left containers behind`);
  }
}
