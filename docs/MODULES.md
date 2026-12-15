# Modules and work streams

Four streams work in parallel. Each owns its server module, client feature folder and tests end to end. Names of people are kept out of the repository; the team keeps the stream ↔ member mapping.

| Stream | Scope                                                            | FRs             | Server modules / shared files                                                                                                                                   |
| ------ | ---------------------------------------------------------------- | --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A      | Sprints, sprint board / dashboard, shared schema and integration | FR-14–17, FR-23 | `modules/sprints/`, `db/schema/sprints.ts`, `db/schema/common.ts`, `server/drizzle/`, `shared/src/contracts/{common,enums,sprints}.ts`, `shared/src/polling.ts` |
| B      | Projects, epics, requirements, acceptance criteria               | FR-01–07        | `modules/projects/`, `modules/epics/`, `modules/requirements/`, `db/schema/{projects,planning}.ts`, `shared/src/contracts/{projects,epics,requirements}.ts`     |
| C      | Test cases, steps, requirement ↔ test links, copy                | FR-08–13        | `modules/test-cases/`, `db/schema/test-design.ts`, `shared/src/contracts/test-cases.ts`                                                                         |
| D      | Test execution, step results, derived statuses, history          | FR-18–22, FR-24 | `modules/runs/`, `db/schema/runs.ts`, `shared/src/contracts/runs.ts`, `shared/src/status/`                                                                      |

Module folders are created by their stream with the first feature PR; none exist yet.

## Dependencies

```
projects ─▶ epics ─▶ requirements ─┬─▶ acceptance criteria
                                   ├─▶ sprints ───────────────┐
test-cases ─▶ steps ─▶ runs ◀──────┘ (links, run history)     ▼
         └──────── links ──────────▶ status (shared, pure) ─▶ board
```

- A module calls another module only through that module's **service** functions, never its tables directly. Exception: read-only queries for the board and statuses (stream A / D) may join across tables.
- Status is computed only by `shared/src/status/derive.ts` (stream D). Other streams call it; they never re-implement a rule.
- Order of work that avoids waiting: B (projects, epics, requirements) and C (test cases, steps) can start at once against the schema; D starts with the run service using test cases created directly in tests; A starts with sprint CRUD and states, then the board once B / C / D services exist.

## Shared files — change rules

- **Schema:** one schema change per pull request, announced to the team first. Change `server/src/db/schema/*.ts`, then `npm run build:shared && npm run db:generate -- --name <short_name>`. Never edit a generated migration or one already merged; rebase and regenerate if `main` gained a migration meanwhile. Stream A reviews every schema PR.
- **Contracts:** change the Zod schema in `shared/src/contracts/` first, in a small PR, before the feature work that uses it. The owner of the contract file reviews.
- **Status rules:** change only with a table-driven test in `derive.test.ts` and a row in `docs/DATA_MODEL.md`. Stream D reviews.

## Live updates

Polling, not push: every screen that shows a status refetches every `STATUS_POLL_INTERVAL_MS` (5 s) and immediately after the user's own successful change. SSE stays optional.

## API conventions

- Base `/api/v1`, JSON, inputs parsed with the shared Zod schemas (unknown fields rejected).
- Errors `{ error: { code, message, details? } }`: `VALIDATION_ERROR` 400, `NOT_FOUND` 404, `CONFLICT` 409 (unique clash, e.g. a second Active sprint), `RULE_VIOLATION` 422 (a business rule, e.g. running a test with no steps).
- No pagination and no optimistic concurrency (see `DATA_MODEL.md` § limitations).
- Planned endpoints: `docs/API.md`.
