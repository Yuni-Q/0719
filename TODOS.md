# TODOS

## Infrastructure

### Select hosting and establish production operations

**What:** Select hosting providers for Next.js, NestJS, and PostgreSQL, then add CI/CD, TLS, database backups and restore drills, and external logs, metrics, and alerts.

**Why:** The initial scaffold is a deployment-aware local foundation, not an operable production system; repeatable delivery and failure recovery require a concrete hosting topology.

**Context:** The web application uses a same-origin `/api/*` proxy backed by the server-only `API_INTERNAL_URL`, while NestJS remains the internal database boundary. Start by selecting providers and documenting the network path, secret ownership, health-check routing, database connection budget, and migration release process. Then add provider-specific manifests and CI verification without exposing the internal API origin to browser code.

**Effort:** L
**Priority:** P1
**Depends on:** Hosting provider selection for web, API, and PostgreSQL

## Security

### Design authentication and per-user isolation

**What:** Select an authentication provider and session model, then implement the NestJS authorization boundary and user-scoped data isolation.

**Why:** A real multi-user service must prevent one user from reading or mutating another user's time-planning and usage records.

**Context:** The initial same-origin proxy intentionally strips cookies and authorization headers because this scaffold has no authentication contract. When this work starts, define the trusted identity handoff, cookie or token lifecycle, CSRF protections, session refresh behavior, stable user identifier, ownership columns, authorization tests, and log-redaction rules together rather than adding a placeholder guard.

**Effort:** L
**Priority:** P1
**Depends on:** Authentication provider and hosting topology selection

## Product

### Validate one-action activity switching

**What:** Build a minimal prototype that switches activities in one action and automatically records elapsed time, then test whether developers keep using it without reminders.

**Why:** The first data model should be driven by evidence that frequent context switching—not another workflow problem—is the main cause of missing actual-usage records.

**Context:** Limit the prototype to daily time allocation, one-action switching, automatic elapsed time, corrections, and a planned-versus-actual summary. Give it to roughly five developers for one week and use observed behavior to define the first product entities, API operations, and committed TypeORM migration instead of beginning with generic CRUD.

**Effort:** M
**Priority:** P2
**Depends on:** Monorepo foundation completion

## Completed
