# Where things live

```
shared/src/                 Zod API contracts + pure domain logic (imported by client and server)
  app-info.ts               GET /api/v1/meta contract, app constants
  errors.ts                 Uniform API error body + error codes / HTTP statuses
  polling.ts                STATUS_POLL_INTERVAL_MS (live status refresh)
  contracts/                Zod request/response schemas per area + enums, limits (docs/API.md)
  status/derive.ts          Pure status rules: run, test, requirement, sprint (docs/DATA_MODEL.md)

server/src/
  index.ts                  Process entry: config → pool → listen → migrations → ready; SIGTERM wiring
  app.ts                    Express app: probes, logging, helmet, /api/v1 router, client hosting, errors
  config.ts                 Environment variables (Zod-validated, never echoes values)
  lifecycle.ts              Graceful shutdown
  static.ts                 Serves client/dist with SPA fallback
  db/pool.ts                pg pool from DATABASE_URL + readiness check
  db/migrate.ts             Startup migrations under a Postgres advisory lock
  db/schema/                Drizzle tables, one file per stream (docs/DATA_MODEL.md, docs/MODULES.md)
  db/schema.integration.test.ts  Real migrations on a throw-away database; DB-enforced rules
  middleware/errors.ts      JSON 404 for /api, error handler
  modules/<feature>/        One folder per feature: *.routes.ts, service, repository, tests
  test/helpers.ts           Test logger + TEST_DATABASE_URL guard
server/drizzle/             Generated SQL migrations (committed)

client/src/
  main.tsx, app/App.tsx     Entry and root component
  api/client.ts             Typed fetch helpers validated with shared schemas
  features/<feature>/       One folder per feature (same names as server modules)
  test/setup.ts             Testing Library setup

.github/workflows/          ci.yml (checks, tests, image build + scan), security.yml (secrets, audit, CodeQL, dependency review)
Dockerfile                  Multi-stage image; runtime is non-root Node 24 Alpine on port 8080
compose.yaml                Local Postgres for development (not used on VibeHub)
```
