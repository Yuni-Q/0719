import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import { resolve } from "node:path";

import {
  assertNoProjectContainers,
  runCompose,
} from "./database-control.js";
import { removeE2EState, writeE2EState } from "./state.js";

const repositoryRoot = resolve(import.meta.dirname, "..");

async function reserveLoopbackPort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolvePromise, rejectPromise) => {
    server.once("error", rejectPromise);
    server.listen(0, "127.0.0.1", resolvePromise);
  });
  const address = server.address();
  if (address === null || typeof address === "string") {
    server.close();
    throw new Error("Failed to reserve a PostgreSQL port");
  }
  await new Promise<void>((resolvePromise, rejectPromise) =>
    server.close((error) =>
      error === undefined ? resolvePromise() : rejectPromise(error),
    ),
  );
  return address.port;
}

function startProcess(
  command: string,
  arguments_: string[],
  options: { cwd: string; env: NodeJS.ProcessEnv },
): ChildProcess {
  return spawn(command, arguments_, {
    ...options,
    detached: true,
    stdio: "inherit",
  });
}

async function terminateProcess(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || child.pid === undefined) return;
  try {
    process.kill(-child.pid, "SIGTERM");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ESRCH") throw error;
  }
  await Promise.race([
    new Promise((resolvePromise) => child.once("exit", resolvePromise)),
    new Promise((resolvePromise) => setTimeout(resolvePromise, 3_000)),
  ]);
  if (child.exitCode === null) {
    try {
      process.kill(-child.pid, "SIGKILL");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ESRCH") throw error;
    }
  }
}

async function waitForUrl(
  url: string,
  children: ChildProcess[],
  timeoutMs = 30_000,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const exited = children.find((child) => child.exitCode !== null);
    if (exited !== undefined) {
      throw new Error(`Owned application process exited with ${exited.exitCode}`);
    }
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(500) });
      if (response.ok) return;
    } catch {
      // The owned service is still starting.
    }
    await new Promise((resolvePromise) => setTimeout(resolvePromise, 100));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function waitForTermination(children: ChildProcess[]): Promise<void> {
  await new Promise<void>((resolvePromise, rejectPromise) => {
    process.once("SIGINT", resolvePromise);
    process.once("SIGTERM", resolvePromise);
    for (const child of children) {
      child.once("error", rejectPromise);
      child.once("exit", (code, signal) => {
        rejectPromise(
          new Error(
            `Owned application process exited early (${String(code ?? signal)})`,
          ),
        );
      });
    }
  });
}

const projectName = `project0719-e2e-${process.pid}-${Date.now()}`;
const databasePort = await reserveLoopbackPort();
const children: ChildProcess[] = [];
let composeStarted = false;

try {
  await writeE2EState({ projectName, port: databasePort });
  runCompose(projectName, databasePort, [
    "up",
    "-d",
    "--wait",
    "postgres-test",
  ]);
  composeStarted = true;

  const api = startProcess(
    process.execPath,
    [resolve(repositoryRoot, "apps/api/dist/main.js")],
    {
      cwd: repositoryRoot,
      env: {
        ...process.env,
        NODE_ENV: "test",
        API_HOST: "127.0.0.1",
        API_PORT: "4000",
        DATABASE_URL: `postgresql://postgres:postgres@127.0.0.1:${databasePort}/project0719_test`,
        LOG_LEVEL: "error",
      },
    },
  );
  children.push(api);
  await waitForUrl("http://127.0.0.1:4000/api/v1/health/live", children);

  const web = startProcess(
    process.execPath,
    [
      resolve(repositoryRoot, "apps/web/node_modules/next/dist/bin/next"),
      "start",
      "-H",
      "127.0.0.1",
      "-p",
      "3000",
    ],
    {
      cwd: resolve(repositoryRoot, "apps/web"),
      env: {
        ...process.env,
        NODE_ENV: "production",
        API_INTERNAL_URL: "http://127.0.0.1:4000",
      },
    },
  );
  children.push(web);
  await waitForUrl("http://127.0.0.1:3000", children);

  console.log(`E2E harness ready (${projectName}, PostgreSQL ${databasePort})`);
  await waitForTermination(children);
} finally {
  await Promise.all(children.map(terminateProcess));
  if (composeStarted) {
    runCompose(projectName, databasePort, ["down", "-v", "--remove-orphans"]);
    assertNoProjectContainers(projectName);
  }
  await removeE2EState();
}
