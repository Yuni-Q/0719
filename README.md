# project0719

`project0719` is the local monorepo foundation for a developer time-management product. It currently proves the Next.js-to-NestJS-to-PostgreSQL path, deterministic OpenAPI client generation, database migration tooling, and isolated automated tests. Product entities, authentication, and production deployment are intentionally not implemented yet.

## Prerequisites

- Node.js `24.18.x`
- pnpm `11.15.0` through Corepack
- Docker with Compose v2

## Local development

```bash
cp .env.example .env
corepack enable
pnpm install --frozen-lockfile
pnpm db:up
pnpm dev
```

Open the status page at <http://localhost:3000>. NestJS health endpoints are available at <http://localhost:4000/api/v1/health/live> and <http://localhost:4000/api/v1/health/ready>.

`pnpm dev` first builds runtime packages, then uses Turbo Watch to rebuild changed dependencies and restart their consumers. Stop the development processes with `Ctrl+C`, then stop the local database when it is no longer needed:

```bash
pnpm db:down
```

## Verification

Run individual repository gates from the root:

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm test:coverage
pnpm build
pnpm api-client:check
pnpm test:e2e
```

`pnpm test:coverage` enforces 100% statements, branches, functions, and lines for authored behavior. Playwright owns an isolated PostgreSQL Compose project and the API/web child processes for each E2E run; it does not reuse the development database.

## OpenAPI client

The committed contract and generated TypeScript client are `packages/api-client/openapi/openapi.json` and `packages/api-client/src/generated/schema.ts`. Generation does not start PostgreSQL or the runtime API.

Regenerate both artifacts after an API contract change:

```bash
pnpm api:openapi
pnpm api-client:generate
```

Confirm that committed artifacts exactly match deterministic generation:

```bash
pnpm api-client:check
```

Application builds consume the committed artifacts and never regenerate them implicitly.

## Database migrations

Migration names must be kebab-case. Create an empty migration or generate one from entity changes with a single name argument:

```bash
pnpm db:migration:create add-activity
pnpm db:migration:generate add-activity
```

Inspect or change the migration state with:

```bash
pnpm db:migration:show
pnpm db:migration:run
pnpm db:migration:revert
```

Migration commands use `DATABASE_URL` from the root `.env`. `synchronize` is always disabled. Automated test databases additionally require `NODE_ENV=test` and a database name ending in `_test`.

## Package boundaries

The workspace is ESM-only. Runtime libraries compile `src` to `dist` and expose only declared package exports; applications must not import another package's source files or expect CommonJS output. Next.js and NestJS consume compiled workspace packages through Turbo's dependency-ordered build graph.

The current scope contains no product entities, CRUD workflows, users, authentication, authorization, or production infrastructure. See the [approved design](docs/superpowers/specs/2026-07-19-turborepo-monorepo-design.md), [implementation plan](docs/superpowers/plans/2026-07-19-turborepo-monorepo-implementation.md), and [follow-up work](TODOS.md) for the boundaries and next decisions.
