# API index

Request/response shapes are the Zod schemas in `shared/src/` (feature contracts in `shared/src/contracts/`). Errors: `{ "error": { "code", "message", "details"? } }`, codes in `shared/src/errors.ts` (`API_ERROR_STATUS`). Any unknown `/api` path or method returns `404` with code `NOT_FOUND`.

Invalid params, query or body → `400 VALIDATION_ERROR` with the Zod issues in `details`. Rules the database enforces map to: unique or foreign-key clash → `409 CONFLICT`, check constraint → `422 RULE_VIOLATION`, malformed value → `400 VALIDATION_ERROR` (`server/src/http/errors.ts`).

## Implemented

| Method | Path           | Purpose                                                  | Contract              |
| ------ | -------------- | -------------------------------------------------------- | --------------------- |
| GET    | `/healthz`     | Liveness probe                                           | `{ status: "ok" }`    |
| GET    | `/readyz`      | Readiness probe (503 when starting, stopping or DB down) | `{ status, reason? }` |
| GET    | `/api/v1/meta` | App name, version, database up/down                      | `appInfoSchema`       |

### Stream C1 — implemented

| Method       | Path                                 | Purpose                   | Contract               |
| ------------ | ------------------------------------ | ------------------------- | ---------------------- |
| GET/POST     | `/api/v1/projects/:pid/test-cases`   | List/create test cases    | `createTestCaseSchema` |
| GET/PATCH    | `/api/v1/test-cases/:id`             | Read/update a test case   | `updateTestCaseSchema` |
| POST         | `/api/v1/test-cases/:id/archive`     | Archive a test case       | —                      |
| POST         | `/api/v1/test-cases/:id/unarchive`   | Unarchive a test case     | —                      |
| GET/POST     | `/api/v1/test-cases/:id/steps`       | List/append ordered steps | `createTestStepSchema` |
| PATCH/DELETE | `/api/v1/steps/:id`                  | Edit/delete a step        | `updateTestStepSchema` |
| PUT          | `/api/v1/test-cases/:id/steps/order` | Reorder steps             | `reorderSchema`        |

### Stream C2 — implemented

| Method     | Path                                         | Purpose                                 | Contract                    |
| ---------- | -------------------------------------------- | --------------------------------------- | --------------------------- |
| GET        | `/api/v1/requirements/:id/tests`             | List tests linked to a requirement      | —                           |
| PUT/DELETE | `/api/v1/requirements/:id/tests/:testCaseId` | Link/unlink a test case and requirement | `requirementTestLinkSchema` |
| GET        | `/api/v1/test-cases/:id/requirements`        | List requirements linked to a test case | —                           |
| POST       | `/api/v1/test-cases/:id/copy`                | Copy a test case                        | `copyTestCaseSchema`        |

## Planned — not implemented yet

All under `/api/v1`. No pagination, no optimistic concurrency (`docs/DATA_MODEL.md` § limitations). Archive / unarchive = `POST …/archive`, `POST …/unarchive`.

| Stream | Area                | Endpoints                                                                                                                                                                              | Input contracts                                                                 |
| ------ | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| B      | Projects            | `GET` `POST /projects` · `GET` `PATCH /projects/:id` · archive / unarchive                                                                                                             | `createProjectSchema`, `updateProjectSchema`                                    |
| B      | Epics               | `GET` `POST /projects/:pid/epics` · `GET` `PATCH /epics/:id` · archive / unarchive · `PUT /projects/:pid/epics/order`                                                                  | `createEpicSchema`, `updateEpicSchema`, `reorderSchema`                         |
| B      | Requirements        | `GET /projects/:pid/requirements?epicId&status&priority&sprintId&q&includeArchived` · `POST /projects/:pid/requirements` · `GET` `PATCH /requirements/:id` · archive / unarchive       | `requirementFilterSchema`, `createRequirementSchema`, `updateRequirementSchema` |
| B      | Acceptance criteria | `GET` `POST /requirements/:id/criteria` · `PATCH` `DELETE /criteria/:id` · `PUT /requirements/:id/criteria/order`                                                                      | `acceptanceCriterionInputSchema`, `reorderSchema`                               |
| A      | Sprints             | `GET` `POST /projects/:pid/sprints` · `GET` `PATCH` `DELETE /sprints/:id` · `POST /sprints/:id/start` · `POST /sprints/:id/complete` · `PUT` `DELETE /sprints/:id/requirements/:reqId` | `createSprintSchema`, `updateSprintSchema`                                      |
| A      | Board               | `GET /sprints/:id/board`                                                                                                                                                               | response `sprintBoardSchema`                                                    |
| D      | Runs                | `POST /test-cases/:id/runs` · `GET /runs/:id` · `PUT /runs/:id/steps/:position` · `POST /runs/:id/complete` · `POST /runs/:id/abort`                                                   | `startRunSchema`, `recordStepResultSchema`; response `testRunDetailSchema`      |
| D      | History             | `GET /test-cases/:id/runs` · `GET /requirements/:id/runs` · `GET /sprints/:id/runs`                                                                                                    | response `testRunSchema[]`                                                      |

Deferred optional: `GET /requirements/:id/trace`.
