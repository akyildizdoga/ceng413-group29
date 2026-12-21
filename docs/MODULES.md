# Modules and work streams

Four streams work in parallel. Each owns its server module, client feature folder and tests end to end. This document and the code use stream IDs; member names appear only in `README.md` and `docs/AI_USAGE_LOG.md` (`docs/DECISIONS.md`).

| Stream | Scope                                                            | FRs                | Server modules / shared files                                                                                                                                                                                                          |
| ------ | ---------------------------------------------------------------- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A      | Sprints, sprint board / dashboard, shared schema and integration | FR-14–17, FR-22–23 | `modules/sprints/`, `app.ts`, `index.ts`, `db/` (except other streams' schema files), `http/`, `test/`, `server/drizzle/`, `shared/src/contracts/{common,enums,sprints}.ts`, `shared/src/polling.ts`, every `package.json` / lock file |
| B      | Projects, epics, requirements, acceptance criteria               | FR-01–07           | `modules/projects/`, `modules/epics/`, `modules/requirements/`, `db/schema/{projects,planning}.ts`, `shared/src/contracts/{projects,epics,requirements}.ts`                                                                            |
| C      | Test cases, steps, requirement ↔ test links, copy                | FR-08–13           | `modules/test-cases/`, `db/schema/test-design.ts`, `shared/src/contracts/test-cases.ts`                                                                                                                                                |
| D      | Test execution, step results, derived statuses, history          | FR-18–21, FR-24    | `modules/runs/` (including `status.service.ts`), `db/schema/runs.ts`, `shared/src/contracts/runs.ts`, `shared/src/status/`                                                                                                             |

FR-22 (sprint progress and health) is served by stream A's board and dashboard; the pure rule `deriveSprintProgress` stays in D's `shared/src/status/` and A only calls it.

On `main` today (file list: `docs/WHERE.md`):

- **A:** `modules/sprints/` (API, FR-14 – FR-17, FR-22 – FR-23), `client/src/features/sprints/` (sprint list, live board, membership, shared sprint hooks), and `client/src/features/dashboard/` (project/workspace dashboard).
- **C:** `modules/test-cases/` (test-case, step, requirement-link and copy routes/services/repositories/tests, FR-08 – FR-13), and `client/src/features/test-cases/` (test-case list/detail, step editor, requirement test links and copy actions).
- **D:** `modules/runs/`: the run service and routes (start, read, record a step, complete, abort: FR-18, FR-19; run history of a test case, a requirement or a sprint: FR-24), the run read model (`runs.repository.ts`) and the status service (`status.service.ts` + `status.repository.ts`: FR-20, FR-21). `client/src/features/runs/`: `RunPage`, `StartRunButton`, `RunHistoryPanel`, `OutcomeBadge` and `queries.ts`; the components keep the props the other pages already use. Its sprint list (`projectSprintsQuery`, `activeSprintQuery`) reads Stream A's shared `sprintsQuery` / `selectActiveSprint`, so runs and sprint pages share one cache entry.

Every module folder and its router (`modules/<name>/<name>.routes.ts`, `<name>Router(deps)`) already exists and is mounted by `app.ts` (F-02). Streams fill in their own files; only stream A edits `app.ts` and the server package files. The client shell (F-02b: route table, layout and navigation, `client/src/api/`, shared UI components, client dependencies) was reassigned to stream B on 2026-12-18; other streams render their pages inside it.

## Dependencies

```
projects ─▶ epics ─▶ requirements ─┬─▶ acceptance criteria
                                   ├─▶ sprints ───────────────┐
test-cases ─▶ steps ─▶ runs ◀──────┘ (links, run history)     ▼
         └──────── links ──────────▶ status (shared, pure) ─▶ board
```

- A module calls another module only through that module's **service** functions, never its tables directly. Exception: **read-only** joins across tables are allowed for statuses, the sprint board, filters and rule checks. Writes to another stream's tables always go through its service.
- Statuses come from `getTestStatuses` / `getRequirementStatuses` in `modules/runs/status.service.ts` (stream D); other modules call them and never query runs for a status themselves.
- Writes use the shared helpers and locking protocol: `server/src/db/helpers.ts`, `docs/INVARIANTS.md` 22–25.
- Status is computed only by `shared/src/status/derive.ts` (stream D). Other streams call it; they never re-implement a rule.
- Order of work that avoids waiting: B (projects, epics, requirements) and C (test cases, steps) can start at once against the schema; D starts with the run service using test cases created directly in tests; A starts with sprint CRUD and states, then the board once B / C / D services exist.

## Shared files — change rules

- **Schema:** one schema change per pull request, announced to the team first. Change `server/src/db/schema/*.ts`, then `npm run build:shared && npm run db:generate -- --name <short_name>`. Never edit a generated migration or one already merged; rebase and regenerate if `main` gained a migration meanwhile. Stream A reviews every schema PR.
- **Contracts:** change the Zod schema in `shared/src/contracts/` first, in a small PR, before the feature work that uses it. The owner of the contract file reviews.
- **Status rules:** change only with a table-driven test in `derive.test.ts` and a row in `docs/DATA_MODEL.md`. Stream D reviews.

## Live updates

Polling, not push. SSE stays optional and is not planned.

1. **Own changes, immediately:** after every successful mutation, call `invalidateProject(queryClient, projectId)` (`client/src/api/queryKeys.ts`). Every mounted query of that project refetches at once. Never pick another stream's query keys by hand: statuses depend on steps, links, runs, archiving and membership, so narrow invalidation misses screens. Project create / edit / archive also invalidates `projectsKey`.
2. **Other browsers, within about 5 s:** screens that show a status use `useStatusQuery`, which polls every `STATUS_POLL_INTERVAL_MS` (5 s) while the tab is visible. Forms and settings use plain `useQuery` without polling. Never poll faster than `STATUS_POLL_INTERVAL_MS`.
3. **Query keys:** every key starts with `projectKey(projectId)`; each stream defines its own keys under it in `client/src/features/<x>/queries.ts`, e.g. `[...projectKey(pid), 'sprints', sprintId, 'board']`. Another stream's data is read through that stream's hooks, not by calling its endpoint again: sprints through `useSprints` / `useActiveSprint` (`docs/WHERE.md` § Sprint hooks).

## API conventions

- Base `/api/v1`, JSON, inputs parsed with the shared Zod schemas (unknown fields rejected).
- Errors `{ error: { code, message, details? } }`: `VALIDATION_ERROR` 400, `NOT_FOUND` 404, `CONFLICT` 409 (unique clash, e.g. a second Active sprint), `RULE_VIOLATION` 422 (a business rule, e.g. running a test with no steps).
- Parse params, query and body with `parseParams` / `parseQuery` / `parseBody` (`server/src/http/validate.ts`); throw `notFound(what)` / `ruleViolation(message)` (`server/src/http/errors.ts`). Postgres rule errors are mapped centrally (23505 / 23503 → 409, 23514 → 422, 22P02 → 400); catch one in the service only to give a clearer message.
- No pagination and no optimistic concurrency (see `DATA_MODEL.md` § limitations).
- Planned endpoints: `docs/API.md`.
