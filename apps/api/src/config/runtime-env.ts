import type { LogLevel } from "@nestjs/common";
import { z } from "zod";

const logLevels = ["fatal", "error", "warn", "log", "debug", "verbose"] as const;

const runtimeEnvironmentSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  API_HOST: z.string().min(1).default("0.0.0.0"),
  API_PORT: z.coerce.number().int().min(1).max(65_535).default(4_000),
  LOG_LEVEL: z
    .string()
    .default("log,warn,error")
    .transform((value, context) => {
      const values = value.split(",");
      if (
        values.length === 0 ||
        values.some(
          (level) =>
            !logLevels.includes(level as (typeof logLevels)[number]),
        )
      ) {
        context.addIssue({
          code: "custom",
          message: "LOG_LEVEL contains an unsupported log level",
        });
        return z.NEVER;
      }
      return values as LogLevel[];
    }),
});

export interface RuntimeEnvironment {
  nodeEnv: "development" | "test" | "production";
  host: string;
  port: number;
  logLevels: LogLevel[];
}

export function parseRuntimeEnvironment(
  env: NodeJS.ProcessEnv,
): RuntimeEnvironment {
  const parsed = runtimeEnvironmentSchema.parse({
    NODE_ENV: env.NODE_ENV,
    API_HOST: env.API_HOST,
    API_PORT: env.API_PORT,
    LOG_LEVEL: env.LOG_LEVEL,
  });

  return {
    nodeEnv: parsed.NODE_ENV,
    host: parsed.API_HOST,
    port: parsed.API_PORT,
    logLevels: parsed.LOG_LEVEL,
  };
}
