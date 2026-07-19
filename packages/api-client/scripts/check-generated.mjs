import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const scopedDirectories = ["openapi", "src/generated"];

async function listScopedFiles(root) {
  const files = [];

  async function visit(directory) {
    const entries = await readdir(directory, { withFileTypes: true });
    for (const entry of entries) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) {
        await visit(path);
      } else if (entry.isFile()) {
        files.push(relative(root, path).replaceAll("\\", "/"));
      }
    }
  }

  for (const directory of scopedDirectories) {
    await visit(join(root, directory));
  }
  return files.sort();
}

export async function assertGeneratedArtifactsMatch(committedRoot, generatedRoot) {
  const committedFiles = await listScopedFiles(committedRoot);
  const generatedFiles = await listScopedFiles(generatedRoot);
  if (JSON.stringify(committedFiles) !== JSON.stringify(generatedFiles)) {
    throw new Error(
      `Generated file list differs: expected ${committedFiles.join(", ")}; received ${generatedFiles.join(", ")}`,
    );
  }

  for (const file of committedFiles) {
    const [committed, generated] = await Promise.all([
      readFile(join(committedRoot, file)),
      readFile(join(generatedRoot, file)),
    ]);
    if (!committed.equals(generated)) {
      throw new Error(`Generated artifact ${file} differs`);
    }
  }
}

export function assertCleanScopedStatus(statusOutput) {
  const dirtyLines = statusOutput
    .split("\n")
    .filter(Boolean)
    .filter((line) => line.startsWith("??") || line[1] !== " ");
  if (dirtyLines.length > 0) {
    throw new Error(
      `Found uncommitted generated artifacts:\n${dirtyLines.join("\n")}`,
    );
  }
}

function run(command, arguments_, options = {}) {
  const result = spawnSync(command, arguments_, {
    cwd: options.cwd,
    encoding: "utf8",
    stdio: options.capture ? "pipe" : "inherit",
  });
  if (result.status !== 0) {
    throw new Error(`${command} ${arguments_.join(" ")} failed`);
  }
  return result.stdout ?? "";
}

async function main() {
  const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const repositoryRoot = resolve(packageRoot, "../..");
  const temporaryRoot = await mkdtemp(join(tmpdir(), "project0719-api-client-"));

  try {
    const openApiOutput = join(temporaryRoot, "openapi/openapi.json");
    const schemaOutput = join(temporaryRoot, "src/generated/schema.ts");
    run(
      "corepack",
      [
        "pnpm",
        "--filter",
        "@project0719/api",
        "openapi:generate",
        "--",
        "--output",
        openApiOutput,
      ],
      { cwd: repositoryRoot },
    );
    run(
      "corepack",
      [
        "pnpm",
        "--filter",
        "@project0719/api-client",
        "exec",
        "openapi-typescript",
        openApiOutput,
        "-o",
        schemaOutput,
      ],
      { cwd: repositoryRoot },
    );

    await assertGeneratedArtifactsMatch(packageRoot, temporaryRoot);
    const status = run(
      "git",
      ["status", "--porcelain", "--untracked-files=all", "--", "openapi", "src/generated"],
      { cwd: packageRoot, capture: true },
    );
    assertCleanScopedStatus(status);
  } finally {
    await rm(temporaryRoot, { force: true, recursive: true });
  }
}

const entryPoint = process.argv[1];
if (
  entryPoint !== undefined &&
  pathToFileURL(resolve(entryPoint)).href === import.meta.url
) {
  void main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
