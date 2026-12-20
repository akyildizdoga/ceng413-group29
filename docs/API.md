# API index

Request/response shapes are the Zod schemas in `shared/src/` (feature contracts in `shared/src/contracts/`). Errors: `{ "error": { "code", "message", "details"? } }`, codes in `shared/src/errors.ts` (`API_ERROR_STATUS`). Any unknown `/api` path or method returns `404` with code `NOT_FOUND`.

Invalid params, query or body → `400 VALIDATION_ERROR` with the Zod issues in `details`. Rules the database enforces map to: unique or foreign-key clash → `409 CONFLICT`, check constraint → `422 RULE_VIOLATION`, malformed value → `400 VALIDATION_ERROR` (`server/src/http/errors.ts`).

## Implemented

| Method | Path                                      | Purpose                                                  | Contract              |
| ------ | ----------------------------------------- | -------------------------------------------------------- | --------------------- |
| GET    | `/healthz`                                | Liveness probe                                           | `{ status: "ok" }`    |
| GET    | `/readyz`                                 | Readiness probe (503 when starting, stopping or DB down) | `{ status, reason? }` |
| GET    | `/api/v1/meta`                            | App name, version, database up/down                      | `appInfoSchema`       |
| GET    | `/api/v1/projects`                        | Projects, optionally including archived rows             | `projectSchema[]`     |
| POST   | `/api/v1/projects`                        | Create a project                                         | `createProjectSchema` |
| GET    | `/api/v1/projects/:projectId`             | One project                                              | `projectSchema`       |
| PATCH  | `/api/v1/projects/:projectId`             | Edit project name/description                            | `updateProjectSchema` |
| POST   | `/api/v1/projects/:projectId/archive`     | Archive a project                                        | `projectSchema`       |
| POST   | `/api/v1/projects/:projectId/unarchive`   | Unarchive a project                                      | `projectSchema`       |
| GET    | `/api/v1/projects/:projectId/epics`       | Epics, optionally including archived rows                | `epicSchema[]`        |
| POST   | `/api/v1/projects/:projectId/epics`       | Create an epic                                           | `createEpicSchema`    |
| GET    | `/api/v1/epics/:epicId`                   | One epic                                                 | `epicSchema`          |
| PATCH  | `/api/v1/epics/:epicId`                   | Edit epic fields                                         | `updateEpicSchema`    |
| POST   | `/api/v1/epics/:epicId/archive`           | Archive an epic                                          | `epicSchema`          |
| POST   | `/api/v1/epics/:epicId/unarchive`         | Unarchive an epic                                        | `epicSchema`          |
| PUT    | `/api/v1/projects/:projectId/epics/order` | Save the 1..n epic order                                 | `reorderSchema`       |

### Requirements and acceptance criteria (stream B, FR-05 – FR-07)

Under `/api/v1`. List filters combine with AND. Search matches literal text in key, title or description, ignoring case. List and detail reads use Stream D statuses.

| Method | Path                                                       | Contract                                                           |
| ------ | ---------------------------------------------------------- | ------------------------------------------------------------------ |
| GET    | `/projects/:projectId/requirements`                        | `requirementFilterSchema` → `requirementWithStatusSchema[]`        |
| POST   | `/projects/:projectId/requirements`                        | `createRequirementSchema` → 201 `requirementSchema`                |
| GET    | `/requirements/:id`                                        | `requirementWithStatusSchema`                                      |
| PATCH  | `/requirements/:id`                                        | `updateRequirementSchema` → `requirementSchema`                    |
| POST   | `/requirements/:id/archive`, `/requirements/:id/unarchive` | `requirementSchema`                                                |
| GET    | `/requirements/:id/criteria`                               | `acceptanceCriterionSchema[]`                                      |
| POST   | `/requirements/:id/criteria`                               | `acceptanceCriterionInputSchema` → 201 `acceptanceCriterionSchema` |
| PATCH  | `/criteria/:id`                                            | `acceptanceCriterionInputSchema` → `acceptanceCriterionSchema`     |
| DELETE | `/criteria/:id`                                            | 204                                                                |
| PUT    | `/requirements/:id/criteria/order`                         | `reorderSchema` → 204, all current ids exactly once                |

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

### Sprints (stream A, FR-14 – FR-17, FR-22 – FR-23)

All under `/api/v1`. Writes in an archived project → `422` (E17). Rules: `server/src/modules/sprints/sprints.service.ts`.

| Method | Path                                             | Purpose                                                                     | Contract → response                       | Errors besides 400 / 404                                                                           |
| ------ | ------------------------------------------------ | --------------------------------------------------------------------------- | ----------------------------------------- | -------------------------------------------------------------------------------------------------- |
| GET    | `/projects/:projectId/sprints`                   | Sprints of a project, by start date                                         | → `sprintSchema[]`                        | —                                                                                                  |
| POST   | `/projects/:projectId/sprints`                   | Create a Planned sprint                                                     | `createSprintSchema` → 201 `sprintSchema` | 422 archived project                                                                               |
| GET    | `/sprints/:sprintId`                             | One sprint                                                                  | → `sprintSchema`                          | —                                                                                                  |
| PATCH  | `/sprints/:sprintId`                             | Edit name, goal, dates (Planned or Active)                                  | `updateSprintSchema` → `sprintSchema`     | 422 Completed; 422 end before start after merging with the stored dates                            |
| DELETE | `/sprints/:sprintId`                             | Delete a Planned sprint (Q4); its memberships go with it                    | → 204                                     | 422 not Planned; 409 test runs point at it                                                         |
| POST   | `/sprints/:sprintId/start`                       | Planned → Active, sets `startedAt`                                          | → `sprintSchema`                          | 422 not Planned; 409 another sprint of the project is Active (E13)                                 |
| POST   | `/sprints/:sprintId/complete`                    | Active → Completed, sets `completedAt`; allowed with unfinished items (E14) | → `sprintSchema`                          | 422 not Active                                                                                     |
| GET    | `/sprints/:sprintId/requirements`                | The sprint's requirements by key, with current status (archived included)   | → `requirementWithStatusSchema[]`         | —                                                                                                  |
| GET    | `/sprints/:sprintId/board`                       | Live statuses, counts, verified percentage and health                       | → `sprintBoardSchema`                     | —                                                                                                  |
| PUT    | `/sprints/:sprintId/requirements/:requirementId` | Add a requirement; adding it again is a no-op                               | → 204                                     | 422 Completed; 404 not in this project; 422 archived requirement; 409 in another open sprint (E12) |
| DELETE | `/sprints/:sprintId/requirements/:requirementId` | Remove a requirement (also from an Active sprint); runs keep their history  | → 204                                     | 422 Completed; 404 not in the sprint                                                               |

### Test runs (stream D, FR-18, FR-19, FR-24)

All under `/api/v1`. A run copies the test case's current steps (positions 1..n) and requirement links; its outcome is derived. Writes to a run need the run in progress and the project not archived (E17); reads also work in archived projects. Rules: `server/src/modules/runs/runs.service.ts`.

| Method | Path                                | Purpose                                                                                             | Contract → response                              | Errors besides 400 / 404                                                                                       |
| ------ | ----------------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| POST   | `/test-cases/:testCaseId/runs`      | Start a run                                                                                         | `startRunSchema` → 201 `testRunDetailSchema`     | 422 no steps (E2), archived project (E17), archived test case (Q17), sprint not this project's Active one (Q7) |
| GET    | `/runs/:runId`                      | One run with its step results in position order                                                     | → `testRunDetailSchema`                          | —                                                                                                              |
| GET    | `/test-cases/:testCaseId/runs`      | Runs of a test case, newest first, requirement ids as at run start; `[]` if none                    | → `testRunSchema[]`                              | —                                                                                                              |
| PUT    | `/runs/:runId/steps/:position`      | Record or re-record one step (Q18); a failed step needs `actualResult` (E16)                        | `recordStepResultSchema` → `testRunDetailSchema` | 422 run finished, archived project (E17)                                                                       |
| POST   | `/runs/:runId/complete`             | Finish a run whose steps are all recorded                                                           | → `testRunDetailSchema`                          | 422 a step not recorded (Q19), run finished, archived project (E17)                                            |
| POST   | `/runs/:runId/abort`                | Finish a run without recording the rest; it no longer counts (E5)                                   | → `testRunDetailSchema`                          | 422 run finished, archived project (E17)                                                                       |
| GET    | `/requirements/:requirementId/runs` | Runs that counted for a requirement (its links at each run's start, Q6), newest first; `[]` if none | → `testRunSchema[]`                              | —                                                                                                              |
| GET    | `/sprints/:sprintId/runs`           | Runs tagged with a sprint, newest first; `[]` if none                                               | → `testRunSchema[]`                              | —                                                                                                              |

## Planned — not implemented yet

All under `/api/v1`. No pagination, no optimistic concurrency (`docs/DATA_MODEL.md` § limitations). Archive / unarchive = `POST …/archive`, `POST …/unarchive`.

| Stream | Area                 | Endpoints                                                                                                                                                                        | Input contracts                                                                 |
| ------ | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| B      | Projects             | `GET` `POST /projects` · `GET` `PATCH /projects/:id` · archive / unarchive                                                                                                       | `createProjectSchema`, `updateProjectSchema`                                    |
| B      | Epics                | `GET` `POST /projects/:pid/epics` · `GET` `PATCH /epics/:id` · archive / unarchive · `PUT /projects/:pid/epics/order`                                                            | `createEpicSchema`, `updateEpicSchema`, `reorderSchema`                         |
| B      | Requirements         | `GET /projects/:pid/requirements?epicId&status&priority&sprintId&q&includeArchived` · `POST /projects/:pid/requirements` · `GET` `PATCH /requirements/:id` · archive / unarchive | `requirementFilterSchema`, `createRequirementSchema`, `updateRequirementSchema` |
| B      | Acceptance criteria  | `GET` `POST /requirements/:id/criteria` · `PATCH` `DELETE /criteria/:id` · `PUT /requirements/:id/criteria/order`                                                                | `acceptanceCriterionInputSchema`, `reorderSchema`                               |
| C      | Links / traceability | `GET /requirements/:id/tests` · `PUT` `DELETE /requirements/:id/tests/:testCaseId` · `GET /requirements/:id/trace`                                                               | —                                                                               |
| C      | Test cases           | `GET` `POST /projects/:pid/test-cases` · `GET` `PATCH /test-cases/:id` · archive / unarchive · `POST /test-cases/:id/copy`                                                       | `createTestCaseSchema`, `updateTestCaseSchema`, `copyTestCaseSchema`            |
| C      | Steps                | `GET` `POST /test-cases/:id/steps` · `PATCH` `DELETE /steps/:id` · `PUT /test-cases/:id/steps/order`                                                                             | `createTestStepSchema`, `updateTestStepSchema`, `reorderSchema`                 |
