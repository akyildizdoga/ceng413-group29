# API index

Request/response shapes are the Zod schemas in `shared/src/` (feature contracts in `shared/src/contracts/`). Errors: `{ "error": { "code", "message", "details"? } }`, codes in `shared/src/errors.ts` (`API_ERROR_STATUS`). Any unknown `/api` path or method returns `404` with code `NOT_FOUND`.

Invalid params, query or body → `400 VALIDATION_ERROR` with the Zod issues in `details`. Rules the database enforces map to: unique or foreign-key clash → `409 CONFLICT`, check constraint → `422 RULE_VIOLATION`, malformed value → `400 VALIDATION_ERROR` (`server/src/http/errors.ts`).

## Implemented

| Method | Path           | Purpose                                                  | Contract              |
| ------ | -------------- | -------------------------------------------------------- | --------------------- |
| GET    | `/healthz`     | Liveness probe                                           | `{ status: "ok" }`    |
| GET    | `/readyz`      | Readiness probe (503 when starting, stopping or DB down) | `{ status, reason? }` |
| GET    | `/api/v1/meta` | App name, version, database up/down                      | `appInfoSchema`       |

## Planned — not implemented yet

All under `/api/v1`. No pagination, no optimistic concurrency (`docs/DATA_MODEL.md` § limitations). Archive / unarchive = `POST …/archive`, `POST …/unarchive`.

| Stream | Area                 | Endpoints                                                                                                                                                                              | Input contracts                                                                 |
| ------ | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| B      | Projects             | `GET` `POST /projects` · `GET` `PATCH /projects/:id` · archive / unarchive                                                                                                             | `createProjectSchema`, `updateProjectSchema`                                    |
| B      | Epics                | `GET` `POST /projects/:pid/epics` · `GET` `PATCH /epics/:id` · archive / unarchive · `PUT /projects/:pid/epics/order`                                                                  | `createEpicSchema`, `updateEpicSchema`, `reorderSchema`                         |
| B      | Requirements         | `GET /projects/:pid/requirements?epicId&status&priority&sprintId&q&includeArchived` · `POST /projects/:pid/requirements` · `GET` `PATCH /requirements/:id` · archive / unarchive       | `requirementFilterSchema`, `createRequirementSchema`, `updateRequirementSchema` |
| B      | Acceptance criteria  | `GET` `POST /requirements/:id/criteria` · `PATCH` `DELETE /criteria/:id` · `PUT /requirements/:id/criteria/order`                                                                      | `acceptanceCriterionInputSchema`, `reorderSchema`                               |
| C      | Links / traceability | `GET /requirements/:id/tests` · `PUT` `DELETE /requirements/:id/tests/:testCaseId` · `GET /requirements/:id/trace`                                                                     | —                                                                               |
| C      | Test cases           | `GET` `POST /projects/:pid/test-cases` · `GET` `PATCH /test-cases/:id` · archive / unarchive · `POST /test-cases/:id/copy`                                                             | `createTestCaseSchema`, `updateTestCaseSchema`, `copyTestCaseSchema`            |
| C      | Steps                | `GET` `POST /test-cases/:id/steps` · `PATCH` `DELETE /steps/:id` · `PUT /test-cases/:id/steps/order`                                                                                   | `createTestStepSchema`, `updateTestStepSchema`, `reorderSchema`                 |
| A      | Sprints              | `GET` `POST /projects/:pid/sprints` · `GET` `PATCH` `DELETE /sprints/:id` · `POST /sprints/:id/start` · `POST /sprints/:id/complete` · `PUT` `DELETE /sprints/:id/requirements/:reqId` | `createSprintSchema`, `updateSprintSchema`                                      |
| A      | Board                | `GET /sprints/:id/board`                                                                                                                                                               | response `sprintBoardSchema`                                                    |
| D      | Runs                 | `POST /test-cases/:id/runs` · `GET /runs/:id` · `PUT /runs/:id/steps/:position` · `POST /runs/:id/complete` · `POST /runs/:id/abort`                                                   | `startRunSchema`, `recordStepResultSchema`; response `testRunDetailSchema`      |
| D      | History              | `GET /test-cases/:id/runs` · `GET /requirements/:id/runs` · `GET /sprints/:id/runs`                                                                                                    | response `testRunSchema[]`                                                      |
