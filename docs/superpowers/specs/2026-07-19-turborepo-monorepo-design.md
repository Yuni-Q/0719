# Turborepo Monorepo Foundation Design

**Status:** Approved for implementation planning  
**Date:** 2026-07-19  
**Scope:** Project scaffold only

## Problem and Boundary

This repository will become a multi-user time-management service for developers who plan time allocations but lose actual-usage records during frequent activity switching. This change creates the engineering foundation only. It does not implement users, time budgets, activities, timers, usage records, or CRUD workflows.

The result is a deployment-aware local monorepo, not an operable production deployment. Provider-specific hosting, authentication, and product validation remain explicit follow-up work in `TODOS.md`.

## Architecture

```text
Browser
   |
   | same-origin REST: /api/v1/*
   v
apps/web (Next.js)
   |
   | server-only proxy using API_INTERNAL_URL
   v
apps/api (NestJS REST)
   |
   v
packages/database (TypeORM) --> PostgreSQL

apps/web --> packages/api-client --> committed OpenAPI contract
   |              |
   +--> packages/ui
   +--> packages/testing (tests only)

all workspaces --> packages/typescript-config
               --> packages/eslint-config
```

NestJS is the only database boundary. Browser code never receives a database secret or an internal API origin. Next.js forwards `/api/*` requests to NestJS using server-only `API_INTERNAL_URL`. The proxy strips hop-by-hop and client-supplied forwarding headers and, because authentication is not part of this scaffold, does not forward cookies or authorization headers.

## Repository Shape

```text
apps/
  api/                  NestJS REST API, Swagger, health, configuration
  web/                  Next.js App Router, React Query, status page, API proxy
packages/
  api-client/           OpenAPI contract, generated types, fetch/query adapters
  database/             TypeORM DataSource, entity and migration boundaries
  eslint-config/        Shared ESLint flat configurations
  testing/              Shared Vitest configuration and test helpers
  typescript-config/    Shared TypeScript configurations
  ui/                   Tailwind-compatible primitives consumed by web
compose.yaml             Development and isolated test PostgreSQL services
package.json             Root commands and package-manager pin
pnpm-workspace.yaml      Workspace membership
turbo.json               Build, watch, lint, typecheck, and test graph
```

Every package must have an initial consumer. `packages/ui` starts only with primitives used by the status page. `packages/testing` contains only helpers used by initial tests.

## Toolchain and Module Policy

- Node.js `24.18.0` LTS and pnpm `11.15.0`.
- Turborepo `2.10.5`, Next.js `16.2.10`, React `19.2.7`, NestJS `11.1.28`.
- TypeORM `0.3.28`, `pg` `8.22.0`, PostgreSQL `18.3-alpine`.
- TanStack React Query `5.101.2`, Tailwind CSS `4.3.3`.
- Vitest `4.1.10`, Playwright `1.61.1`, ESLint `9.39.5`, typescript-eslint `8.64.0`.
- OpenAPI tooling: `@nestjs/swagger` `11.4.6`, `openapi-typescript` `7.13.0`, `openapi-fetch` `0.17.0`, `openapi-react-query` `0.5.4`.

All direct dependencies use exact versions and the lockfile is committed. The workspace is ESM-only. Runtime packages declare `"type": "module"`, compile `src` to `dist`, expose only declared ESM export maps, and do not support CommonJS or internal source imports.

The root aliases `typescript` to `npm:@typescript/typescript6@6.0.2`. Scripts call the alias-provided `tsc6` binary, while tools importing the `typescript` package resolve the same compiler API. TypeScript 7 is deferred until the lint toolchain supports its programmatic API.

## Environment Contract

The root `.env.example` documents all variables. An ignored root `.env` is loaded by root scripts with dotenvx so commands behave consistently regardless of package working directory.

| Variable | Owner | Local default | Purpose |
|---|---|---|---|
| `NODE_ENV` | API and web | `development` | Runtime mode |
| `API_HOST` | API | `0.0.0.0` | Listen address |
| `API_PORT` | API | `4000` | Listen port |
| `DATABASE_URL` | API and migrations | development PostgreSQL URL | Database connection |
| `TEST_DATABASE_URL` | DB tests and E2E harness | test PostgreSQL on port `55432` | Isolated test connection |
| `DB_POOL_MAX` | API | `10` | Maximum connections per process |
| `DB_IDLE_TIMEOUT_MS` | API | `10000` | Idle pool timeout |
| `LOG_LEVEL` | API | `log,warn,error` | Allowed Nest log levels |
| `API_INTERNAL_URL` | web server | `http://localhost:4000` | Internal NestJS origin |

Compile-only builds and database-free OpenAPI generation require no runtime environment. API startup validates only API-owned variables. Next.js validates `API_INTERNAL_URL` at request time. The Playwright harness starts an owned database and gives its API child process a run-specific `DATABASE_URL` whose database name ends in `_test`.

## Development and Build Graph

Runtime libraries compile to `dist` through dependency-ordered Turbo builds. Root `pnpm dev` performs one dependency-ordered setup build and then runs `turbo watch dev`:

- changed runtime libraries are rebuilt through their normal `build` tasks;
- API and web development tasks are persistent and interruptible;
- Turbo Watch reruns affected tasks and restarts consumers when upstream outputs change;
- `build` depends on upstream `^build` tasks and declares `dist/**` outputs;
- lint, typecheck, test, and build are available from the repository root.

The root build proves dependency-ordered compilation from missing outputs. A hot-edit smoke test proves changes in each runtime package reach its consumer without manually restarting the root development command.

## API and Security Foundation

The API prefix is `/api/v1`. Initial routes are:

- `GET /api/v1/health/live` → `200 {"status":"ok"}` without a database check.
- `GET /api/v1/health/ready` → `200 {"status":"ok","checks":{"database":"up"}}` when PostgreSQL responds.
- `GET /api/v1/health/ready` → `503 {"status":"error","checks":{"database":"down"}}` when readiness fails.

The Swagger document is generated offline for the committed OpenAPI contract; this scaffold does not expose a runtime documentation route.

NestJS enables Helmet, a global validation pipe with whitelist, unknown-field rejection and transformation, an explicit body limit, shutdown hooks, and production error redaction. Unexpected API errors use `{"statusCode":500,"code":"INTERNAL_ERROR","message":"Internal server error"}`.

Startup attempts use a two-second connection timeout, at most three attempts, and a 500 ms delay. The API does not listen when initial database connection fails. Runtime readiness uses explicit driver connection, statement, and query timeouts plus an outer 500 ms response deadline. Pool defaults are `DB_POOL_MAX=10` and `DB_IDLE_TIMEOUT_MS=10000`.

The Next.js proxy returns a redacted `502 {"statusCode":502,"code":"UPSTREAM_UNAVAILABLE","message":"API unavailable"}` when the upstream URL is malformed or unavailable. The proxy is routing, not access control; trusted infrastructure may call NestJS health routes directly.

## OpenAPI and Typed Client

`apps/api` contains a side-effect-free `ContractAppModule`. It shares controllers and DTOs with the runtime module but does not import TypeORM, create a pool, read `DATABASE_URL`, or run infrastructure lifecycle work. Contract-only dependency stubs throw if executed. A test compares runtime and contract controller registration so endpoints cannot silently disappear from the generated document.

Committed artifacts are:

- `packages/api-client/openapi/openapi.json`;
- `packages/api-client/src/generated/schema.ts`.

The generated `.ts` source compiles normally and emits declarations. Handwritten `ApiError`, fetch configuration, and React Query adapters remain outside `src/generated`.

`pnpm api-client:check` generates into a temporary directory, compares exact expected files and contents, and rejects scoped untracked files. It does not mutate committed artifacts or require PostgreSQL. Normal application builds consume committed artifacts and never regenerate them.

The browser client uses same-origin `/api/v1`. Non-2xx and network failures become thrown `ApiError` values so React Query receives either successful data or a typed error. The initial readiness query uses a 30-second stale time, one retry after 500 ms, and a visible manual retry action.

## Database and Migrations

`packages/database` owns the TypeORM DataSource, entities, and migrations. Data Mapper is used and `synchronize` is always `false`. Root commands expose create, generate, run, show, and revert through a package-local wrapper with consistent path and argument handling.

No fake entity, baseline table, no-op migration, or synthetic migration integration test is committed. Current tests cover command arguments, DataSource options, disabled synchronization, and unsafe test-target rejection. A test database is valid only when `NODE_ENV=test` and its name ends with `_test`.

The first real product entity must include a committed migration and an integration test that applies all committed migrations to a uniquely named Compose project, verifies the schema, and reverts or destroys only that owned project.

## Web Foundation

The Next.js App Router application includes:

- a client-side QueryClient provider;
- a readiness status page with loading, healthy, unavailable, automatic retry, and manual retry states;
- a same-origin API proxy;
- Tailwind CSS v4;
- shared UI primitives imported from compiled `packages/ui` output.

`apps/web/src/app/globals.css` includes `@source "../../../../packages/ui/src"` so Tailwind discovers shared package utility classes. This page proves connectivity and error handling; it is not the product interface.

## Verification Strategy

Vitest targets 100% statements, branches, functions, and lines for authored code. Generated types, declarations, static configuration, and framework-generated files are explicitly excluded.

Coverage includes:

- environment validation and database pool configuration;
- liveness, healthy readiness, bounded unavailable readiness, and redacted errors;
- contract generation without database variables and runtime/contract controller parity;
- proxy forwarding, header stripping, upstream failure, and body limits;
- typed API error normalization and React Query state transitions;
- shared UI semantics and variants;
- migration command and unsafe-target guards;
- deterministic generated-artifact drift checks;
- clean-checkout build and dependency-aware development updates.

Playwright runs Chromium against an owned test stack and verifies two flows:

1. a clean start reaches the healthy status page;
2. an API/database outage produces an unavailable state and manual retry returns to healthy after recovery.

Each run uses a unique Compose project name. Global teardown stops only owned child processes, containers, and volumes, including on failure.

Root completion gates are `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm api-client:check`, and Playwright E2E.

## NOT in Scope

- Authentication, authorization, sessions, and per-user isolation.
- Product entities and workflows for budgets, activities, timers, and usage records.
- Provider-specific deployment, CI/CD, container images, TLS, backups, scaling, and zero-downtime migrations.
- External logs, metrics, traces, alerting, and SLOs.
- Public browser-to-NestJS access and CORS configuration.
- Package publication, CommonJS output, and cross-browser or visual-regression suites.

## Follow-up Work

Repository [`TODOS.md`](../../../TODOS.md) records three accepted items with full context:

1. choose hosting and establish production operations;
2. design authentication and per-user isolation;
3. validate one-action activity switching before defining the product schema.

## Acceptance Criteria

- A clean checkout installs with the pinned pnpm version.
- `pnpm db:up` waits for PostgreSQL health and `pnpm dev` starts both applications.
- The status page reaches every documented query state through the same-origin proxy.
- Health and error responses match their exact status and JSON contracts.
- Swagger and deterministic typed-client generation work without PostgreSQL.
- TypeORM commands are documented, `synchronize` remains disabled, and unsafe test targets are rejected.
- Root lint, typecheck, unit/integration tests, build, contract drift check, and Playwright flows pass.
- `.env.example` and README provide complete local onboarding commands.
