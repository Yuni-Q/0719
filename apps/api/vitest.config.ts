import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      exclude: [
        "src/**/*.test.ts",
        "src/main.ts",
        "src/openapi/generate.ts",
        "src/app.module.ts",
        "src/contract-app.module.ts",
        "src/database/database.tokens.ts",
        "src/health/health.contract.ts",
        "src/health/health.module.ts",
        "src/health/health.responses.ts",
      ],
      thresholds: {
        statements: 100,
        branches: 100,
        functions: 100,
        lines: 100,
      },
    },
  },
});
