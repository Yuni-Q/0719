# Turborepo Monorepo Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build and verify a pnpm/Turborepo workspace containing a Next.js web app, NestJS REST API, PostgreSQL/TypeORM boundary, generated OpenAPI client, React Query, Tailwind CSS, shared packages, and isolated browser tests without adding product-domain behavior.

**Architecture:** Browser traffic stays same-origin through a narrow Next.js `/api/*` proxy backed by server-only `API_INTERNAL_URL`; NestJS is the only PostgreSQL boundary. Runtime packages compile ESM to `dist`, OpenAPI generation uses a database-free contract module, and root Turbo tasks coordinate build, watch, lint, typecheck, unit/integration tests, and Playwright.

**Tech Stack:** Node.js 24.18.0, pnpm 11.15.0, Turborepo 2.10.5, TypeScript 6.0.2, Next.js 16.2.10, React 19.2.7, NestJS 11.1.28, PostgreSQL 18.3, TypeORM 0.3.28, TanStack React Query 5.101.2, Tailwind CSS 4.3.3, Vitest 4.1.10, Playwright 1.61.1.

## Global Constraints

- Follow [the approved design](../specs/2026-07-19-turborepo-monorepo-design.md) and keep product entities, authentication, deployment manifests, and external telemetry out of scope.
- Use exact dependency versions through the pnpm workspace catalog and commit `pnpm-lock.yaml`.
- Alias `typescript` to `npm:@typescript/typescript6@6.0.2`; invoke the compiler as `tsc6`.
- Keep every runtime package ESM-only with explicit `exports` and no consumer imports from another package's `src` tree.
- Keep TypeORM `synchronize: false` in every environment and reject unsafe test database targets.
- Generate OpenAPI without `DATABASE_URL` or a live PostgreSQL service; committed generated TypeScript lives at `packages/api-client/src/generated/schema.ts`.
- Use the same-origin browser base path `/api/v1`; never expose `API_INTERNAL_URL` as `NEXT_PUBLIC_*`.
- Use Conventional Commits for every task commit.
- Use `apply_patch` for manual file edits during execution.

---

## File Map

| Area | Responsibility |
|---|---|
| Root manifests and scripts | Package catalog, workspace membership, Turbo graph, environment loading, verification entrypoints |
| `packages/typescript-config` | Strict ESM Node, React-library, and Next.js compiler bases |
| `packages/eslint-config` | Shared ESLint 10 flat configurations for Node and Next.js |
| `packages/testing` | Shared Vitest defaults and React Query test provider |
| `packages/database` | Validated TypeORM options, DataSource creation, entity/migration registries, safe CLI argument construction |
| `apps/api` | Nest bootstrap, runtime/contract modules, health contracts, database readiness, Swagger generation |
| `packages/api-client` | Committed OpenAPI document, generated schema, typed transport/query client, drift checker |
| `packages/ui` | Status badge and surface primitives used by the web app |
| `apps/web` | App Router shell, QueryClient provider, status page, server-only API proxy |
| `e2e` | Owned Compose/application harness and two Chromium critical flows |

### Task 1: Workspace, Toolchain, and Shared Configuration

**Files:**
- Create: `.gitignore`
- Create: `.nvmrc`
- Create: `.node-version`
- Create: `.env.example`
- Create: `package.json`
- Create: `pnpm-workspace.yaml`
- Create: `turbo.json`
- Create: `packages/typescript-config/package.json`
- Create: `packages/typescript-config/base.json`
- Create: `packages/typescript-config/node.json`
- Create: `packages/typescript-config/react-library.json`
- Create: `packages/typescript-config/nextjs.json`
- Create: `packages/eslint-config/package.json`
- Create: `packages/eslint-config/base.js`
- Create: `packages/eslint-config/node.js`
- Create: `packages/eslint-config/next.js`

**Interfaces:**
- Produces: workspace catalog entries; `@project0719/typescript-config/{base,node,react-library,nextjs}.json`; `@project0719/eslint-config/{base,node,next}`; root scripts used by every later task.

- [ ] **Step 1: Pin the runtime and ignore generated/local state**

Create both version files with `24.18.0`. Create `.gitignore` with exactly:

```gitignore
node_modules/
.turbo/
.next/
dist/
coverage/
playwright-report/
test-results/
.env
.tmp/
.superpowers/
*.tsbuildinfo
```

Create `.env.example` with development and test PostgreSQL URLs, `API_HOST=0.0.0.0`, `API_PORT=4000`, `DB_POOL_MAX=10`, `DB_IDLE_TIMEOUT_MS=10000`, `LOG_LEVEL=log,warn,error`, and `API_INTERNAL_URL=http://localhost:4000`.

- [ ] **Step 2: Create the exact workspace catalog and root scripts**

Use `pnpm-workspace.yaml` with `apps/*` and `packages/*`. Pin the approved versions plus these verified supporting packages: `@eslint/js` 10.0.1, `@nestjs/testing` 11.1.28, `@testing-library/jest-dom` 6.9.1, `@testing-library/react` 16.3.2, `@testing-library/user-event` 14.6.1, `@types/node` 24.13.3, `@types/pg` 8.20.0, `@types/react` 19.2.17, `@types/react-dom` 19.2.3, `@types/supertest` 7.2.1, `@vitest/coverage-v8` 4.1.10, `class-transformer` 0.5.1, `class-validator` 0.15.1, `eslint-config-next` 16.2.10, `helmet` 8.3.0, `jsdom` 29.1.1, `postcss` 8.5.19, `reflect-metadata` 0.2.2, `rxjs` 7.8.2, `supertest` 7.2.2, `tsx` 4.23.1, and `zod` 4.4.3.

Root `package.json` must include:

```json
{
  "name": "project0719",
  "private": true,
  "type": "module",
  "packageManager": "pnpm@11.15.0",
  "engines": { "node": ">=24.18.0 <25", "pnpm": "11.15.0" },
  "scripts": {
    "dev:setup": "turbo run build --filter='./packages/*'",
    "dev": "pnpm dev:setup && dotenvx run -f .env -- turbo watch dev",
    "build": "turbo run build",
    "lint": "turbo run lint",
    "typecheck": "turbo run typecheck",
    "test": "turbo run test",
    "test:coverage": "turbo run test:coverage",
    "test:e2e": "pnpm build && playwright test",
    "api:openapi": "pnpm --filter @project0719/api openapi:generate -- --output ../../packages/api-client/openapi/openapi.json",
    "api-client:generate": "pnpm --filter @project0719/api-client generate",
    "api-client:check": "pnpm --filter @project0719/api-client check",
    "db:up": "dotenvx run -f .env -- docker compose up -d --wait postgres",
    "db:down": "dotenvx run -f .env -- docker compose down",
    "db:migration:create": "dotenvx run -f .env -- pnpm --filter @project0719/database migration:create --",
    "db:migration:generate": "dotenvx run -f .env -- pnpm --filter @project0719/database migration:generate --",
    "db:migration:run": "dotenvx run -f .env -- pnpm --filter @project0719/database migration:run",
    "db:migration:show": "dotenvx run -f .env -- pnpm --filter @project0719/database migration:show",
    "db:migration:revert": "dotenvx run -f .env -- pnpm --filter @project0719/database migration:revert",
    "verify": "pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm api-client:check"
  },
  "devDependencies": {
    "@dotenvx/dotenvx": "catalog:",
    "@playwright/test": "catalog:",
    "@types/node": "catalog:",
    "eslint": "catalog:",
    "turbo": "catalog:",
    "typescript": "npm:@typescript/typescript6@6.0.2",
    "vitest": "catalog:"
  }
}
```

- [ ] **Step 3: Define the Turbo graph**

Create `turbo.json` with `build` depending on `^build`, `typecheck` and tests depending on `^build`, cached `lint`, and a non-cached persistent/interruptible `dev`. Declare `.next/**` excluding `.next/cache/**`, `dist/**`, and `coverage/**` outputs. Put API/database/web variables in `globalEnv` so runtime-affecting values participate in cache keys.

- [ ] **Step 4: Add strict shared TypeScript and ESLint exports**

`base.json` must enable `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `verbatimModuleSyntax`, `isolatedModules`, `skipLibCheck`, and NodeNext ESM. `node.json` adds Node types; `react-library.json` adds `jsx: react-jsx`; `nextjs.json` uses `module: ESNext`, `moduleResolution: Bundler`, `jsx: preserve`, `noEmit: true`, DOM libs, and the Next plugin.

Export ESLint flat config arrays. `base.js` composes `@eslint/js` recommended and `typescript-eslint` recommended type-checked rules with `projectService: true`; `node.js` adds Node globals; `next.js` composes the base with `eslint-config-next/core-web-vitals` and `eslint-config-next/typescript`. Ignore generated schema, `dist`, `.next`, coverage, and Playwright output.

- [ ] **Step 5: Install and verify the empty task graph**

Run: `corepack pnpm install`

Expected: pnpm 11.15.0 creates `pnpm-lock.yaml` with no floating dependency ranges.

Run: `corepack pnpm turbo run build --dry=json`

Expected: valid JSON and no package-manager or Turbo configuration error.

- [ ] **Step 6: Commit**

```bash
git add .gitignore .nvmrc .node-version .env.example package.json pnpm-workspace.yaml turbo.json pnpm-lock.yaml packages/typescript-config packages/eslint-config
git commit -m "chore: initialize pnpm turbo workspace"
```

### Task 2: Shared Testing Package and Database Boundary

**Files:**
- Create: `packages/testing/package.json`
- Create: `packages/testing/tsconfig.json`
- Create: `packages/testing/src/index.ts`
- Create: `packages/testing/src/query-client.tsx`
- Create: `packages/testing/src/query-client.test.tsx`
- Create: `packages/database/package.json`
- Create: `packages/database/tsconfig.json`
- Create: `packages/database/src/config.ts`
- Create: `packages/database/src/config.test.ts`
- Create: `packages/database/src/entities/index.ts`
- Create: `packages/database/src/migrations/index.ts`
- Create: `packages/database/src/data-source.ts`
- Create: `packages/database/src/migration-cli.ts`
- Create: `packages/database/src/migration-cli.test.ts`
- Create: `packages/database/src/index.ts`

**Interfaces:**
- Produces: `createTestQueryClient(): QueryClient`; `createDatabaseConfig(env, mode): DatabaseConfig`; `createAppDataSource(env): DataSource`; `assertSafeTestDatabase(url, nodeEnv): void`; `buildMigrationInvocation(command, args, cwd): MigrationInvocation`.

- [ ] **Step 1: Write failing shared QueryClient tests**

Assert that `createTestQueryClient()` disables retries, sets `gcTime` to infinity, and returns a fresh client per call. Run `pnpm --filter @project0719/testing test`; expect failure because the factory is not exported.

- [ ] **Step 2: Implement and build `packages/testing`**

Implement:

```tsx
export function createTestQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false, gcTime: Infinity }
    }
  });
}
```

Export a `TestQueryClientProvider` that accepts `children` and an optional client. Configure Vitest with jsdom for this package and compile it to `dist` with ESM exports.

Run: `pnpm --filter @project0719/testing test && pnpm --filter @project0719/testing build`

Expected: tests pass and `dist/index.js` plus `dist/index.d.ts` exist.

- [ ] **Step 3: Write failing database configuration tests**

Cover development defaults, explicit pool overrides, malformed URLs, non-positive pool values, `synchronize: false`, one-second test timeouts, and rejection unless both `NODE_ENV=test` and the database name ends in `_test`.

The central assertions are:

```ts
expect(createDatabaseConfig(validEnv, "runtime")).toMatchObject({
  synchronize: false,
  poolMax: 10,
  idleTimeoutMs: 10_000
});
expect(() => assertSafeTestDatabase("postgresql://localhost/project0719", "test")).toThrow(/_test/);
expect(() => assertSafeTestDatabase(testUrl, "development")).toThrow(/NODE_ENV=test/);
```

Run: `pnpm --filter @project0719/database test`

Expected: failure because the configuration functions do not exist.

- [ ] **Step 4: Implement database configuration and DataSource creation**

Define:

```ts
export interface DatabaseConfig {
  url: string;
  synchronize: false;
  poolMax: number;
  idleTimeoutMs: number;
  connectionTimeoutMs: number;
  queryTimeoutMs: number;
}

export function createAppDataSource(env: NodeJS.ProcessEnv): DataSource {
  const config = createDatabaseConfig(env, env.NODE_ENV === "test" ? "test" : "runtime");
  return new DataSource({
    type: "postgres",
    url: config.url,
    synchronize: false,
    entities,
    migrations,
    extra: {
      max: config.poolMax,
      idleTimeoutMillis: config.idleTimeoutMs,
      connectionTimeoutMillis: config.connectionTimeoutMs,
      query_timeout: config.queryTimeoutMs,
      statement_timeout: config.queryTimeoutMs
    }
  });
}
```

Use zod to validate URL and positive integers. Runtime timeouts are 2,000 ms; test timeouts are 1,000 ms. Keep entity and migration arrays empty and exported.

- [ ] **Step 5: Write failing migration CLI contract tests**

Test exact TypeORM arguments for `create`, `generate`, `run`, `show`, and `revert`; reject missing or non-kebab-case names; verify `generate` includes `-d src/data-source.ts` and commands use `node --import tsx`.

- [ ] **Step 6: Implement the safe CLI wrapper**

Make `buildMigrationInvocation` pure and keep `spawnSync` only in `main()`. Resolve the workspace-local `typeorm/cli.js`, return non-zero child status unchanged, and never enable synchronization. The wrapper accepts exactly these public command names: `create`, `generate`, `run`, `show`, `revert`.

Run: `pnpm --filter @project0719/database test && pnpm --filter @project0719/database build`

Expected: all database and shared-testing tests pass; database output exports only public configuration, DataSource, and guard functions.

- [ ] **Step 7: Commit**

```bash
git add packages/testing packages/database pnpm-lock.yaml
git commit -m "feat: add database and testing foundations"
```

### Task 3: NestJS REST API, Health, and Security

**Files:**
- Create: `apps/api/package.json`
- Create: `apps/api/tsconfig.json`
- Create: `apps/api/src/config/runtime-env.ts`
- Create: `apps/api/src/config/runtime-env.test.ts`
- Create: `apps/api/src/database/database.module.ts`
- Create: `apps/api/src/database/database.tokens.ts`
- Create: `apps/api/src/health/health.contract.ts`
- Create: `apps/api/src/health/health.controller.ts`
- Create: `apps/api/src/health/health.module.ts`
- Create: `apps/api/src/health/typeorm-database-readiness.ts`
- Create: `apps/api/src/health/health.controller.test.ts`
- Create: `apps/api/src/health/typeorm-database-readiness.test.ts`
- Create: `apps/api/src/common/http-exception.filter.ts`
- Create: `apps/api/src/common/http-exception.filter.test.ts`
- Create: `apps/api/src/app.module.ts`
- Create: `apps/api/src/contract-app.module.ts`
- Create: `apps/api/src/configure-app.ts`
- Create: `apps/api/src/bootstrap.ts`
- Create: `apps/api/src/bootstrap.test.ts`
- Create: `apps/api/src/main.ts`

**Interfaces:**
- Consumes: `createAppDataSource(env): DataSource`.
- Produces: `DATABASE_READINESS` injection token; `DatabaseReadiness.check(): Promise<{database: "up"}>`; `createConfiguredApp(module, options)` for runtime and contract generation; exact live/ready/error HTTP contracts.

- [ ] **Step 1: Write failing environment and health contract tests**

Verify valid API defaults, invalid ports/log levels, liveness without a database call, ready `200` for `{database:"up"}`, and exact ready `503` for `ReadinessUnavailableError`.

Use Supertest assertions with exact bodies:

```ts
await request(app.getHttpServer()).get("/api/v1/health/live")
  .expect(200, { status: "ok" });
await request(app.getHttpServer()).get("/api/v1/health/ready")
  .expect(503, { status: "error", checks: { database: "down" } });
```

Run: `pnpm --filter @project0719/api test`

Expected: failure because the module and controller do not exist.

- [ ] **Step 2: Implement the dynamic health module and exact error mapping**

Define `DATABASE_READINESS = Symbol("DATABASE_READINESS")`. `HealthModule.register(provider)` must install one provider behind that token and the shared `HealthController`. Export `API_CONTROLLER_TYPES = [HealthController] as const` from the health contract so runtime/contract parity is statically testable.

The filter maps readiness failures to the exact 503 body and unexpected production failures to:

```json
{"statusCode":500,"code":"INTERNAL_ERROR","message":"Internal server error"}
```

No response or structured log may include stack traces, SQL, URLs, or connection strings.

- [ ] **Step 3: Write failing bounded-readiness tests**

Use a fake DataSource whose `query()` never settles and assert `check()` rejects within 650 ms. Add cases for a connection rejection, query rejection, and success. Use fake timers only for the outer deadline; keep one real-time HTTP assertion to prove the response bound.

- [ ] **Step 4: Implement the production readiness adapter**

`TypeOrmDatabaseReadiness.check()` races `SELECT 1` with a 500 ms deadline and normalizes every failure to `ReadinessUnavailableError`. Driver connection/query/statement timeouts remain configured by `packages/database`; the outer deadline bounds HTTP response time even when pool acquisition stalls.

- [ ] **Step 5: Write failing bootstrap lifecycle tests**

Inject a DataSource factory that fails three times. Assert exactly three attempts, two 500 ms delays, no `listen()` call, and destruction of any initialized source on shutdown. Add a success case proving listen occurs only after database initialization.

- [ ] **Step 6: Implement runtime composition and security**

`DatabaseModule` initializes with at most three attempts. `AppModule` imports it and `HealthModule.register({useClass: TypeOrmDatabaseReadiness})`; `ContractAppModule` imports only `HealthModule` with a stub that throws if executed.

`configureApp` sets prefix `api/v1`, Helmet, JSON body limit `1mb`, global `ValidationPipe({whitelist:true, forbidNonWhitelisted:true, transform:true})`, the exception filter, JSON logging in production, and shutdown hooks. Do not call `enableCors`.

Run: `pnpm --filter @project0719/api test && pnpm --filter @project0719/api build`

Expected: all API tests pass and the compiled API imports `@project0719/database` only through its public export.

- [ ] **Step 7: Commit**

```bash
git add apps/api pnpm-lock.yaml
git commit -m "feat: add nest health api foundation"
```

### Task 4: Database-Free OpenAPI and Typed API Client

**Files:**
- Create: `apps/api/src/openapi/create-document.ts`
- Create: `apps/api/src/openapi/create-document.test.ts`
- Create: `apps/api/src/openapi/generate.ts`
- Create: `packages/api-client/package.json`
- Create: `packages/api-client/tsconfig.json`
- Create: `packages/api-client/openapi/openapi.json` (generated)
- Create: `packages/api-client/src/generated/schema.ts` (generated)
- Create: `packages/api-client/src/api-error.ts`
- Create: `packages/api-client/src/client.ts`
- Create: `packages/api-client/src/client.test.ts`
- Create: `packages/api-client/src/index.ts`
- Create: `packages/api-client/scripts/check-generated.mjs`
- Create: `packages/api-client/scripts/check-generated.test.mjs`

**Interfaces:**
- Consumes: `ContractAppModule`, `API_CONTROLLER_TYPES`.
- Produces: `createApiClients(baseUrl = "", fetchImpl?)` returning typed `fetchClient` and `apiQueryClient`; `ApiError`; deterministic contract generation and drift checking.

- [ ] **Step 1: Write failing contract-generation tests**

Delete `DATABASE_URL` inside the test, create the Swagger document from `ContractAppModule`, and assert both health paths plus 200/503 schemas exist. Spy on `DataSource.prototype.initialize` and assert it is never called. Compare the contract controller constant used by runtime and contract composition.

- [ ] **Step 2: Implement deterministic document generation**

Create the Nest application without listening, configure global API behavior, build Swagger metadata with no timestamp, recursively sort object keys, write a trailing newline, and always close the app. `generate.ts` accepts required `--output <absolute-or-relative-path>` and creates only the parent directory and target file.

Run: `env -u DATABASE_URL pnpm --filter @project0719/api openapi:generate -- --output ../../packages/api-client/openapi/openapi.json`

Expected: deterministic JSON containing `/api/v1/health/live` and `/api/v1/health/ready`.

- [ ] **Step 3: Generate the initial schema and write failing client tests**

Run `openapi-typescript openapi/openapi.json -o src/generated/schema.ts`. Test successful readiness data, documented HTTP error, unexpected HTTP body, and rejected browser fetch. Expected errors are:

```ts
new ApiError({ status: 503, code: "UPSTREAM_ERROR", message: "Request failed", body })
new ApiError({ status: null, code: "NETWORK_ERROR", message: "Network request failed", body: null })
```

- [ ] **Step 4: Implement the typed transport/query boundary**

Create `openapi-fetch` with default base URL `""` so generated paths such as `/api/v1/health/ready` remain same-origin without becoming `/api/v1/api/v1/...`. Wrap fetch rejections as network `ApiError`, and install an `onResponse` middleware that parses non-2xx bodies and throws `ApiError`. Pass the fetch client to `openapi-react-query` and return both clients from `createApiClients` so tests and the web app can inject a fetch implementation.

- [ ] **Step 5: Implement exact generated-artifact drift checking**

The check script creates an OS temporary directory, invokes API document and schema generation there, compares the sorted expected file list and bytes against committed artifacts, and then runs:

```bash
git status --porcelain --untracked-files=all -- openapi src/generated
```

Fail on changed, missing, extra, or untracked scoped files. Clean the temporary directory in `finally`; never rewrite committed artifacts during `check`.

Run: `pnpm api-client:check && pnpm --filter @project0719/api-client test && pnpm --filter @project0719/api-client build`

Expected: no drift, client tests pass, and `dist` contains JavaScript plus declarations for generated and handwritten exports.

- [ ] **Step 6: Commit**

```bash
git add apps/api/src/openapi packages/api-client package.json pnpm-lock.yaml
git commit -m "feat: generate typed openapi client"
```

### Task 5: Shared UI and Next.js Status Application

**Files:**
- Create: `packages/ui/package.json`
- Create: `packages/ui/tsconfig.json`
- Create: `packages/ui/src/status-badge.tsx`
- Create: `packages/ui/src/status-badge.test.tsx`
- Create: `packages/ui/src/surface.tsx`
- Create: `packages/ui/src/index.ts`
- Create: `apps/web/package.json`
- Create: `apps/web/tsconfig.json`
- Create: `apps/web/next.config.ts`
- Create: `apps/web/postcss.config.mjs`
- Create: `apps/web/src/app/globals.css`
- Create: `apps/web/src/app/layout.tsx`
- Create: `apps/web/src/app/page.tsx`
- Create: `apps/web/src/providers/query-provider.tsx`
- Create: `apps/web/src/features/api-status/api-status.tsx`
- Create: `apps/web/src/features/api-status/api-status.test.tsx`
- Create: `apps/web/src/app/api/[...path]/proxy.ts`
- Create: `apps/web/src/app/api/[...path]/proxy.test.ts`
- Create: `apps/web/src/app/api/[...path]/route.ts`
- Create: `apps/web/vitest.config.ts`
- Create: `apps/web/vitest.setup.ts`

**Interfaces:**
- Consumes: `createApiClients`, generated health operation, `createTestQueryClient`.
- Produces: same-origin status page; `proxyRequest(request, path, dependencies): Promise<Response>`; status badge variants `loading | healthy | unavailable`.

- [ ] **Step 1: Write failing UI primitive tests**

Assert semantic status text and `role="status"` for each variant, and that `Surface` renders the requested heading and children. Run the package test and expect missing exports.

- [ ] **Step 2: Implement and build the minimal UI package**

Use a closed variant map rather than accepting arbitrary class names:

```ts
const variants = {
  loading: "bg-amber-100 text-amber-900",
  healthy: "bg-emerald-100 text-emerald-900",
  unavailable: "bg-rose-100 text-rose-900"
} as const;
```

Compile ESM to `dist`; do not add a general design system or unused primitives.

- [ ] **Step 3: Write failing proxy tests**

Cover path/query preservation, allowed request and response headers, stripped `cookie`, `authorization`, `connection`, `forwarded`, and `x-forwarded-*`, GET without a body, non-GET body forwarding, malformed URL, upstream rejection/timeout, and the exact redacted 502 response.

- [ ] **Step 4: Implement the bounded same-origin proxy**

`proxyRequest` receives injected `fetchImpl` and `getApiInternalUrl` for tests. Parse the upstream with `new URL`, append `/api/${path.join("/")}`, copy the browser query, allow only `accept` and `content-type` request headers, and use `AbortSignal.timeout(1_000)`. Return only `content-type` and `cache-control` response headers. Map every setup/transport failure to:

```json
{"statusCode":502,"code":"UPSTREAM_UNAVAILABLE","message":"API unavailable"}
```

Export `GET`, `POST`, `PUT`, `PATCH`, and `DELETE` from `route.ts` by delegating to the shared function; do not enable a rewrite or expose the internal URL.

- [ ] **Step 5: Write failing React Query status tests**

With a fresh test QueryClient and mocked typed client, assert loading, healthy, unavailable, one automatic retry after 500 ms, exhausted retry, manual retry returning to loading, and recovery to healthy. Use fake timers for retry timing and real Testing Library queries for visible states.

- [ ] **Step 6: Implement the Next.js app and Tailwind scan**

Use one browser-side API client with empty base URL and the generated operation path `/api/v1/health/ready`. The query options come from `apiQueryClient.queryOptions("get", "/api/v1/health/ready")`; set `staleTime: 30_000`, `retry: 1`, and `retryDelay: 500`. Render the shared badge and surface, and call `refetch()` from the visible retry button.

Start `globals.css` with:

```css
@import "tailwindcss";
@source "../../../../packages/ui/src";
```

Do not configure `transpilePackages`; web imports the compiled `@project0719/ui` output.

Run: `pnpm --filter @project0719/ui test && pnpm --filter @project0719/web test && pnpm --filter @project0719/web build`

Expected: component/proxy tests pass and the Next.js production build succeeds without `DATABASE_URL` or a public API variable.

- [ ] **Step 7: Commit**

```bash
git add packages/ui apps/web pnpm-lock.yaml
git commit -m "feat: add next status application"
```

### Task 6: PostgreSQL Compose and Cross-Workspace Integration

**Files:**
- Create: `compose.yaml`
- Create: `apps/api/src/health/health.integration.test.ts`
- Create: `apps/api/src/openapi/contract-parity.test.ts`
- Create: `scripts/smoke-dev-watch.mjs`
- Modify: `package.json`
- Modify: `turbo.json`

**Interfaces:**
- Produces: healthy `postgres` service; profile-gated `postgres-test`; integration tests proving API state transitions; smoke command proving compiled-package watch propagation.

- [ ] **Step 1: Add Compose services with health and ownership boundaries**

Define `postgres` on `${POSTGRES_PORT:-5432}:5432` with a named development volume. Define `postgres-test` only under profile `test`, on `${TEST_POSTGRES_PORT:-55432}:5432`, with a separate volume and `project0719_test` database. Both use `postgres:18.3-alpine` and `pg_isready` health checks. Never share volumes or database names.

- [ ] **Step 2: Write the API post-start outage integration test**

Start the Nest test app with a mutable fake `DatabaseReadiness`. Assert healthy live/ready, switch the fake to unavailable, assert live remains 200 and ready becomes exact 503 within 650 ms, switch back, and assert ready recovers.

- [ ] **Step 3: Add contract parity and development-watch smoke tests**

The parity test must compare the runtime and contract controller exports. Before changing anything, the watch smoke script refuses to run unless each target file has no staged or unstaged diff. It then starts root development, waits for both ports, records each runtime package's `dist/index.js` modification time, appends one newline to that package's existing `src/index.ts`, and waits for both a newer compiled output and Turbo's dependent-consumer restart message. It restores the exact original bytes in `finally`, verifies the restored bytes, and terminates owned processes. Run it only in an explicit `test:dev-watch` command because it temporarily edits and restores source files.

- [ ] **Step 4: Run integration verification**

Run:

```bash
cp .env.example .env
pnpm db:up
pnpm --filter @project0719/api test
pnpm api-client:check
pnpm build
pnpm db:down
```

Expected: Compose waits for health, all API integration tests pass, contract check has no drift, build succeeds, and the developer database is stopped without touching a test project.

- [ ] **Step 5: Commit**

```bash
git add compose.yaml apps/api scripts package.json turbo.json
git commit -m "test: add workspace integration coverage"
```

### Task 7: Owned Playwright Stack and Critical Browser Flows

**Files:**
- Create: `playwright.config.ts`
- Create: `e2e/harness.ts`
- Create: `e2e/state.ts`
- Create: `e2e/database-control.ts`
- Create: `e2e/status.spec.ts`
- Modify: `package.json`

**Interfaces:**
- Produces: one Playwright `webServer` command that owns Compose, API, and web processes; database outage/recovery helpers scoped to the run's Compose project.

- [ ] **Step 1: Write the failing healthy browser test**

Navigate to `/`, assert the heading and loading status, then expect the healthy badge. Configure Chromium only, one worker, trace on first retry, screenshot on failure, and base URL `http://127.0.0.1:3000`.

- [ ] **Step 2: Implement the owned stack harness**

Generate `project0719-e2e-<pid>-<timestamp>`, reserve an available loopback port for test PostgreSQL, and write `.tmp/e2e-state.json` containing only project name and port. Start Compose with explicit `-p`, profile `test`, and `TEST_POSTGRES_PORT`. Spawn the compiled API with `NODE_ENV=test` and `DATABASE_URL` derived from that port; spawn Next.js with `API_INTERNAL_URL=http://127.0.0.1:4000`.

Wait for PostgreSQL health, API liveness, and web readiness. On `SIGINT`, `SIGTERM`, child exit, or setup failure, terminate owned child processes and run `docker compose -p <project> --profile test down -v --remove-orphans`. Keep the harness alive until Playwright terminates it.

- [ ] **Step 3: Write the failing outage/retry browser test**

After the page is healthy, stop only the state file's `postgres-test` service, click retry after the UI becomes unavailable, start the same service with `up -d --wait`, click retry again, and assert healthy. Verify no internal URL, SQL, or connection string appears in visible text.

- [ ] **Step 4: Implement scoped database control and teardown assertions**

Every database-control command must require a project name beginning with `project0719-e2e-` before invoking Docker. Add an after-run check that the named project has no remaining containers. Never call Compose without `-p` from E2E code.

Run: `pnpm test:e2e`

Expected: both Chromium tests pass; `docker ps -a --filter label=com.docker.compose.project=<run-project>` returns no containers afterward.

- [ ] **Step 5: Commit**

```bash
git add playwright.config.ts e2e package.json pnpm-lock.yaml
git commit -m "test: add isolated playwright flows"
```

### Task 8: Documentation, Coverage, and Final Verification

**Files:**
- Create: `README.md`
- Create: `apps/api/vitest.config.ts`
- Modify: `apps/web/vitest.config.ts`
- Create: `packages/api-client/vitest.config.ts`
- Create: `packages/database/vitest.config.ts`
- Create: `packages/testing/vitest.config.ts`
- Create: `packages/ui/vitest.config.ts`
- Modify: `package.json`
- Modify: `.env.example` if verification exposes a missing variable

**Interfaces:**
- Consumes: every root command and environment contract.
- Produces: complete local onboarding and one final `pnpm verify` gate plus Playwright.

- [ ] **Step 1: Configure authored-code coverage gates**

Set statements, branches, functions, and lines to 100% for authored source. Exclude generated OpenAPI types, declarations, static config, entrypoints that only call an already-tested bootstrap, and framework output. Do not exclude a branch solely to make the threshold pass.

Run: `pnpm test:coverage`

Expected: every package meets 100%. Any failure is an unexpected implementation defect: stop this task, use `superpowers:systematic-debugging` to identify the uncovered authored branch, add the smallest behavior assertion to the owning test, and resume only after that package reaches 100% without widening exclusions.

- [ ] **Step 2: Write complete onboarding documentation**

README must document prerequisites, `cp .env.example .env`, install, `db:up`, `dev`, URLs, lint/typecheck/test/build/coverage/E2E, deterministic API-client generation/check, every migration command with its name argument, `db:down`, ESM/compiled package boundaries, and the fact that no product entities or auth exist.

- [ ] **Step 3: Run the clean-checkout-equivalent verification**

Run:

```bash
pnpm install --frozen-lockfile
pnpm lint
pnpm typecheck
pnpm test:coverage
pnpm build
pnpm api-client:check
pnpm test:e2e
git diff --check
git status --short
```

Expected: every command exits 0; the final status lists only the intentional README/config/test changes for this task before commit, with no generated drift, temporary state, Compose resources, or changed source sentinels.

- [ ] **Step 4: Commit**

```bash
git add README.md .env.example package.json apps/api/vitest.config.ts apps/web/vitest.config.ts packages/api-client/vitest.config.ts packages/database/vitest.config.ts packages/testing/vitest.config.ts packages/ui/vitest.config.ts
git commit -m "docs: document monorepo development workflow"
```

- [ ] **Step 5: Verify the committed repository**

Run: `git status --short && git log --oneline -10`

Expected: clean working tree and a sequence of Conventional Commits matching the eight task boundaries.
