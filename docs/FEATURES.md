# Features

One row per capability. Definitions marked [P] are our proposed interpretation of the instructor's FR groups (see `PRODUCT.md`). Update the row in the same pull request as the code.

Status: `planned` · `in progress` · `done`

| ID    | Capability                                                                                           | Status      | Owner path                                    | Notes                                 |
| ----- | ---------------------------------------------------------------------------------------------------- | ----------- | --------------------------------------------- | ------------------------------------- |
| F-00  | Foundation: landing page, `/healthz`, `/readyz`, `GET /api/v1/meta`, DB pool, migrations, Docker, CI | in progress | `server/src/`, `client/src/features/landing/` | Phase 0                               |
| FR-01 | [P] Create and list projects                                                                         | planned     | `*/projects/`                                 |                                       |
| FR-02 | [P] Edit and archive/unarchive projects                                                              | planned     | `*/projects/`                                 |                                       |
| FR-03 | [P] Create, edit, archive epics                                                                      | planned     | `*/epics/`                                    |                                       |
| FR-04 | [P] Epic priorities and ordering                                                                     | planned     | `*/epics/`                                    |                                       |
| FR-05 | [P] Requirement CRUD under an epic                                                                   | planned     | `*/requirements/`                             |                                       |
| FR-06 | [P] Acceptance criteria (ordered)                                                                    | planned     | `*/requirements/`                             |                                       |
| FR-07 | [P] Requirement filtering and search                                                                 | planned     | `*/requirements/`                             |                                       |
| FR-08 | [P] Requirement ↔ test links with latest results                                                     | planned     | `*/requirements/`, `*/testcases/`             |                                       |
| FR-09 | [P] Test cases linked to requirements                                                                | planned     | `*/testcases/`                                |                                       |
| FR-10 | [P] Edit and archive test cases                                                                      | planned     | `*/testcases/`                                |                                       |
| FR-11 | [P] Ordered test steps                                                                               | planned     | `*/testcases/`                                |                                       |
| FR-12 | [P] Reorder test steps                                                                               | planned     | `*/testcases/`                                |                                       |
| FR-13 | [P] Copy a test case                                                                                 | planned     | `*/testcases/`                                |                                       |
| FR-14 | [P] Create and edit sprints                                                                          | planned     | `*/sprints/`                                  |                                       |
| FR-15 | [P] Add requirements to a sprint                                                                     | planned     | `*/sprints/`                                  |                                       |
| FR-16 | [P] Remove requirements from a sprint                                                                | planned     | `*/sprints/`                                  |                                       |
| FR-17 | [P] Sprint states (Planned → Active → Completed)                                                     | planned     | `*/sprints/`                                  |                                       |
| FR-18 | [P] Start a test execution                                                                           | planned     | `*/executions/`                               |                                       |
| FR-19 | [P] Record step results                                                                              | planned     | `*/executions/`                               |                                       |
| FR-20 | [P] Derived test status                                                                              | planned     | `shared/src/status/`                          |                                       |
| FR-21 | [P] Derived requirement status                                                                       | planned     | `shared/src/status/`                          |                                       |
| FR-22 | [P] Derived sprint progress/health                                                                   | planned     | `shared/src/status/`                          |                                       |
| FR-23 | [P] Live sprint board                                                                                | planned     | `*/sprints/`, `server/src/live/`              | Live updates introduced in this phase |
| FR-24 | [P] Execution history                                                                                | planned     | `*/executions/`                               |                                       |

`*/x/` = `server/src/modules/x/` and `client/src/features/x/`.
