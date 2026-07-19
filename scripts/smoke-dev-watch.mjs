import { spawn, spawnSync } from "node:child_process";
import { readFile, stat, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

import {
  hasConsumerRestart,
  listOwnedProcessTree,
} from "./smoke-dev-watch-helpers.mjs";

const repositoryRoot = resolve(import.meta.dirname, "..");
const targets = [
  {
    name: "database",
    source: "packages/database/src/index.ts",
    output: "packages/database/dist/index.js",
    consumer: "@project0719/api:dev",
  },
  {
    name: "api-client",
    source: "packages/api-client/src/index.ts",
    output: "packages/api-client/dist/index.js",
    consumer: "@project0719/web:dev",
  },
  {
    name: "ui",
    source: "packages/ui/src/index.ts",
    output: "packages/ui/dist/index.js",
    consumer: "@project0719/web:dev",
  },
];

function runGitDiff(arguments_) {
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn("git", arguments_, { cwd: repositoryRoot, stdio: "ignore" });
    child.once("error", rejectPromise);
    child.once("exit", (code) => resolvePromise(code ?? 1));
  });
}

async function assertTargetsClean() {
  for (const target of targets) {
    const unstaged = await runGitDiff(["diff", "--quiet", "--", target.source]);
    const staged = await runGitDiff([
      "diff",
      "--cached",
      "--quiet",
      "--",
      target.source,
    ]);
    if (unstaged !== 0 || staged !== 0) {
      throw new Error(`${target.source} must be clean before the watch smoke test`);
    }
  }
}

async function waitFor(description, predicate, timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await predicate()) return;
    await new Promise((resolvePromise) => setTimeout(resolvePromise, 100));
  }
  throw new Error(`Timed out waiting for ${description}`);
}

async function waitForUrl(url) {
  await waitFor(url, async () => {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(500) });
      return response.status < 500;
    } catch {
      return false;
    }
  });
}

async function terminate(child) {
  if (child.exitCode !== null) return;
  if (child.pid === undefined) return;
  const processTable = spawnSync("ps", ["-axo", "pid=,ppid="], {
    encoding: "utf8",
  }).stdout;
  const ownedProcessIds = listOwnedProcessTree(child.pid, processTable);
  for (const pid of ownedProcessIds) {
    try {
      process.kill(pid, "SIGTERM");
    } catch (error) {
      if (error?.code !== "ESRCH") throw error;
    }
  }
  await Promise.race([
    new Promise((resolvePromise) => child.once("exit", resolvePromise)),
    new Promise((resolvePromise) => setTimeout(resolvePromise, 3_000)),
  ]);
  for (const pid of ownedProcessIds) {
    try {
      process.kill(pid, 0);
      process.kill(pid, "SIGKILL");
    } catch (error) {
      if (error?.code !== "ESRCH") throw error;
    }
  }
}

await assertTargetsClean();
const originals = new Map();
let logs = "";
const development = spawn("corepack", ["pnpm", "dev"], {
  cwd: repositoryRoot,
  env: process.env,
  stdio: ["ignore", "pipe", "pipe"],
});
development.stdout.on("data", (chunk) => {
  const text = chunk.toString();
  logs += text;
  process.stdout.write(text);
});
development.stderr.on("data", (chunk) => {
  const text = chunk.toString();
  logs += text;
  process.stderr.write(text);
});

try {
  await waitForUrl("http://127.0.0.1:4000/api/v1/health/live");
  await waitForUrl("http://127.0.0.1:3000");

  for (const target of targets) {
    const sourcePath = resolve(repositoryRoot, target.source);
    const outputPath = resolve(repositoryRoot, target.output);
    const original = await readFile(sourcePath);
    originals.set(sourcePath, original);
    const before = (await stat(outputPath)).mtimeMs;
    const logOffset = logs.length;

    await writeFile(sourcePath, Buffer.concat([original, Buffer.from("\n")]));
    await waitFor(`${target.name} compiled output`, async () =>
      (await stat(outputPath)).mtimeMs > before,
    );
    await waitFor(`${target.consumer} restart`, () => {
      const recent = logs.slice(logOffset);
      return hasConsumerRestart(recent, target.consumer);
    });
    await writeFile(sourcePath, original);
    const restored = await readFile(sourcePath);
    if (!restored.equals(original)) {
      throw new Error(`Failed to restore ${target.source}`);
    }
  }
} finally {
  for (const [sourcePath, original] of originals) {
    await writeFile(sourcePath, original);
  }
  await terminate(development);
}
