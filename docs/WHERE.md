# Where things live

```
shared/src/                 Zod API contracts + pure domain logic (imported by client and server)
  app-info.ts               GET /api/v1/meta contract, app constants
  errors.ts                 Uniform API error body + error codes / HTTP statuses
  polling.ts                STATUS_POLL_INTERVAL_MS (live status refresh)
  contracts/                Zod request/response schemas per area + enums, limits (docs/API.md)
  status/derive.ts          Pure status rules: run, test, requirement, sprint (docs/DATA_MODEL.md)

server/src/
  index.ts                  Process entry: config → pool → db → listen → migrations → ready; SIGTERM wiring
  app.ts                    Express app: probes, logging, helmet, /api/v1 + feature routers, client hosting, errors
  config.ts                 Environment variables (Zod-validated, never echoes values)
  lifecycle.ts              Graceful shutdown
  static.ts                 Serves client/dist with SPA fallback
  db/pool.ts                pg pool from DATABASE_URL + readiness check
  db/client.ts              createDb(pool): Drizzle with the full schema; types Db, Tx, DbOrTx
  db/helpers.ts             assertProjectWritable, nextKey, appendPosition, reorderChildren,
                            deleteChildAndRenumber; locking protocol (docs/INVARIANTS.md 22-25)
  db/migrate.ts             Startup migrations under a Postgres advisory lock
  db/schema/                Drizzle tables, one file per stream (docs/DATA_MODEL.md, docs/MODULES.md)
  db/schema.integration.test.ts  Real migrations on a throw-away database; DB-enforced rules
  http/errors.ts            HttpError, notFound, ruleViolation; JSON 404 for /api; error handler (Postgres codes)
  http/validate.ts          parseBody / parseQuery / parseParams with the shared Zod schemas -> 400
  modules/<feature>/        One folder per feature: <feature>.routes.ts (mounted), service, tests
  modules/projects/         Project routes, service, repository and integration tests (Stream B)
  modules/epics/            Epic routes, service, repository and integration tests (Stream B)
  modules/requirements/     Requirement and criterion routes, service, repository and tests (Stream B)
  modules/sprints/          Sprints, states and membership (stream A, FR-14 – FR-17): routes, service, integration tests
  modules/runs/             Test runs (stream D, FR-18 – FR-21, FR-24):
    runs.routes.ts            start a run, read a run, record a step, complete / abort; run history of a
                              test case, a requirement or a sprint
    runs.service.ts           startRun, recordStepResult, completeRun, abortRun, getRun, listTestCaseRuns,
                              listRequirementRuns, listSprintRuns
    runs.repository.ts        run reads with derived outcomes (listRuns, findRunDetail)
    status.service.ts         getTestStatuses / getRequirementStatuses (used by every stream)
    status.repository.ts      bulk status queries + pure builders that call shared/src/status
    *.integration.test.ts     runs.start, runs.steps, runs.history, status.service (TEST_DATABASE_URL)
  test/helpers.ts           Test logger + TEST_DATABASE_URL guard
  test/db.ts                createTestDatabase(): throw-away migrated database on TEST_DATABASE_URL
  test/app.ts               createTestApp(db) for Supertest
  test/fixtures.ts          Direct-insert builders: project, epic, requirement, criterion, test case + steps,
                            link, sprint, membership, run with step results and requirement links
server/drizzle/             Generated SQL migrations (committed)

client/src/
  main.tsx, app/App.tsx     Entry, QueryClient provider and router provider
  app/routes.tsx            Exact shared route table and page ownership
  app/projectSections.ts    Project destinations and section selection before opening a project
  app/AppLayout.tsx         Shared responsive layout, project navigation and meta footer
  api/http.ts               Typed fetch helpers validated with shared schemas
  api/queryKeys.ts          Project query keys and invalidation helpers
  api/useStatusQuery.ts     Five-second visible-tab status polling
  features/<feature>/       One folder per feature (same names as server modules)
  features/projects/        ProjectsPage, ProjectSettingsPage, ProjectArchiveAction, queries and frontend tests (Stream B)
  features/epics/           EpicsPage, queries and frontend tests (Stream B)
  features/requirements/    RequirementsPage, RequirementDetailPage, queries and tests (Stream B)
  features/sprints/         Sprint list, sprint page (state changes, edit, membership), add-requirement picker (A)
    queries.ts                Shared sprint hooks for every stream (see "Sprint hooks" below)
  features/runs/            Test runs (stream D): RunPage (record steps, complete / abort), StartRunButton,
                            RunHistoryPanel (test case, requirement or sprint), OutcomeBadge, queries, tests
  components/ui/            Shared badges, error/loading/empty states and date formatting
  test/render.tsx           QueryClient + MemoryRouter test providers and fetch mock
  test/setup.ts             Testing Library setup

.github/workflows/          ci.yml (checks, tests, image build + scan), security.yml (secrets, audit, CodeQL, dependency review)
Dockerfile                  Multi-stage image; runtime is non-root Node 24 Alpine on port 8080
compose.yaml                Local Postgres for development (not used on VibeHub)
```

## Sprint hooks for other streams

Import from `client/src/features/sprints/queries.ts` (e.g. `import { useActiveSprint } from '../sprints/queries'` inside `client/src/features/<x>/`). Read sprints only through these, so every screen shares one cache entry and one request.

| Export                                       | Returns                                                                                                  |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `useSprints(projectId)`                      | `useQuery` result with `Sprint[]` (`GET /projects/:projectId/sprints`)                                   |
| `useActiveSprint(projectId, { enabled? })`   | the same query with `select: selectActiveSprint`: the Active sprint or `null`                            |
| `sprintsQuery(projectId)`                    | `{ queryKey, queryFn }` for `useQuery`, `useStatusQuery` or prefetching                                  |
| `selectActiveSprint(sprints)`                | pure: the Active sprint (at most one, E13) or `null`                                                     |
| `sprintsKey(projectId)`                      | `['projects', projectId, 'sprints']` = `[...projectKey(projectId), 'sprints']` (the key B's filter uses) |
| `sprintKey(projectId, sprintId)`             | `[...sprintsKey(projectId), sprintId]`                                                                   |
| `sprintRequirementsKey(projectId, sprintId)` | `[...sprintKey(projectId, sprintId), 'requirements']`                                                    |

After any write, call `invalidateProject(queryClient, projectId)` (`client/src/api/queryKeys.ts`); never invalidate sprint keys by hand (`docs/MODULES.md` § Live updates).
