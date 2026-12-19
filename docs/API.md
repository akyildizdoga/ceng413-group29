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

### Sprints (stream A, FR-14 – FR-17)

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
| PUT    | `/sprints/:sprintId/requirements/:requirementId` | Add a requirement; adding it again is a no-op                               | → 204                                     | 422 Completed; 404 not in this project; 422 archived requirement; 409 in another open sprint (E12) |
| DELETE | `/sprints/:sprintId/requirements/:requirementId` | Remove a requirement (also from an Active sprint); runs keep their history  | → 204                                     | 422 Completed; 404 not in the sprint                                                               |

## Planned — not implemented yet

All under `/api/v1`. No pagination, no optimistic concurrency (`docs/DATA_MODEL.md` § limitations). Archive / unarchive = `POST …/archive`, `POST …/unarchive`.

| Stream | Area                 | Endpoints                                                                                                                                                                              | Input contracts                                                            |
| ------ | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| C      | Links / traceability | `GET /requirements/:id/tests` · `PUT` `DELETE /requirements/:id/tests/:testCaseId` · `GET /requirements/:id/trace`                                                                     | —                                                                          |
| C      | Test cases           | `GET` `POST /projects/:pid/test-cases` · `GET` `PATCH /test-cases/:id` · archive / unarchive · `POST /test-cases/:id/copy`                                                             | `createTestCaseSchema`, `updateTestCaseSchema`, `copyTestCaseSchema`       |
| C      | Steps                | `GET` `POST /test-cases/:id/steps` · `PATCH` `DELETE /steps/:id` · `PUT /test-cases/:id/steps/order`                                                                                   | `createTestStepSchema`, `updateTestStepSchema`, `reorderSchema`            |
| A      | Sprints              | `GET` `POST /projects/:pid/sprints` · `GET` `PATCH` `DELETE /sprints/:id` · `POST /sprints/:id/start` · `POST /sprints/:id/complete` · `PUT` `DELETE /sprints/:id/requirements/:reqId` | `createSprintSchema`, `updateSprintSchema`                                 |
| A      | Board                | `GET /sprints/:id/board`                                                                                                                                                               | response `sprintBoardSchema`                                               |
| D      | Runs                 | `POST /test-cases/:id/runs` · `GET /runs/:id` · `PUT /runs/:id/steps/:position` · `POST /runs/:id/complete` · `POST /runs/:id/abort`                                                   | `startRunSchema`, `recordStepResultSchema`; response `testRunDetailSchema` |
| D      | History              | `GET /test-cases/:id/runs` · `GET /requirements/:id/runs` · `GET /sprints/:id/runs`                                                                                                    | response `testRunSchema[]`                                                 |
