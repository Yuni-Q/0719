import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";

export interface E2EState {
  projectName: string;
  port: number;
}

export const E2E_STATE_PATH = resolve(import.meta.dirname, "../.tmp/e2e-state.json");

function parseState(value: unknown): E2EState {
  if (
    value === null ||
    typeof value !== "object" ||
    typeof Reflect.get(value, "projectName") !== "string" ||
    !Number.isInteger(Reflect.get(value, "port"))
  ) {
    throw new Error("Invalid E2E state file");
  }
  return {
    projectName: Reflect.get(value, "projectName") as string,
    port: Reflect.get(value, "port") as number,
  };
}

export async function writeE2EState(state: E2EState): Promise<void> {
  await mkdir(dirname(E2E_STATE_PATH), { recursive: true });
  await writeFile(E2E_STATE_PATH, `${JSON.stringify(state, null, 2)}\n`, "utf8");
}

export async function readE2EState(): Promise<E2EState> {
  return parseState(JSON.parse(await readFile(E2E_STATE_PATH, "utf8")) as unknown);
}

export async function removeE2EState(): Promise<void> {
  await rm(E2E_STATE_PATH, { force: true });
}
