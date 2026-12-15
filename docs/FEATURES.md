# Features

One row per capability. Definitions marked [P] are our proposed interpretation of the instructor's FR groups (see `PRODUCT.md`). Update the row in the same pull request as the code. Streams A–D: `docs/MODULES.md`.

Status: `planned` · `in progress` · `done`. Every FR row already has its tables (`docs/DATA_MODEL.md`) and Zod contracts (`shared/src/contracts/`); "planned" means the routes, services and screens are still to do.

| ID    | Capability                                                                                           | Stream | Status      | Owner path                                    | Notes                                         |
| ----- | ---------------------------------------------------------------------------------------------------- | ------ | ----------- | --------------------------------------------- | --------------------------------------------- |
| F-00  | Foundation: landing page, `/healthz`, `/readyz`, `GET /api/v1/meta`, DB pool, migrations, Docker, CI | A      | done        | `server/src/`, `client/src/features/landing/` | Phase 0; live since release 20261214.1        |
| F-01  | Data model, migration, shared contracts, status functions                                            | A      | done        | `server/src/db/schema/`, `shared/src/`        | Not deployed yet. Status rules owned by D     |
| FR-01 | [P] Create and list projects                                                                         | B      | planned     | `*/projects/`                                 |                                               |
| FR-02 | [P] Edit and archive/unarchive projects                                                              | B      | planned     | `*/projects/`                                 |                                               |
| FR-03 | [P] Create, edit, archive epics                                                                      | B      | planned     | `*/epics/`                                    |                                               |
| FR-04 | [P] Epic priorities and ordering                                                                     | B      | planned     | `*/epics/`                                    |                                               |
| FR-05 | [P] Requirement CRUD under an epic                                                                   | B      | planned     | `*/requirements/`                             |                                               |
| FR-06 | [P] Acceptance criteria (ordered)                                                                    | B      | planned     | `*/requirements/`                             |                                               |
| FR-07 | [P] Requirement filtering and search                                                                 | B      | planned     | `*/requirements/`                             |                                               |
| FR-08 | [P] Requirement ↔ test links with latest results                                                     | C      | planned     | `*/test-cases/`                               |                                               |
| FR-09 | [P] Test cases linked to requirements                                                                | C      | planned     | `*/test-cases/`                               |                                               |
| FR-10 | [P] Edit and archive test cases                                                                      | C      | planned     | `*/test-cases/`                               |                                               |
| FR-11 | [P] Ordered test steps                                                                               | C      | planned     | `*/test-cases/`                               |                                               |
| FR-12 | [P] Reorder test steps                                                                               | C      | planned     | `*/test-cases/`                               |                                               |
| FR-13 | [P] Copy a test case                                                                                 | C      | planned     | `*/test-cases/`                               |                                               |
| FR-14 | [P] Create and edit sprints                                                                          | A      | planned     | `*/sprints/`                                  |                                               |
| FR-15 | [P] Add requirements to a sprint                                                                     | A      | planned     | `*/sprints/`                                  |                                               |
| FR-16 | [P] Remove requirements from a sprint                                                                | A      | planned     | `*/sprints/`                                  |                                               |
| FR-17 | [P] Sprint states (Planned → Active → Completed)                                                     | A      | planned     | `*/sprints/`                                  | One Active sprint enforced by the database    |
| FR-18 | [P] Start a test execution                                                                           | D      | planned     | `*/runs/`                                     |                                               |
| FR-19 | [P] Record step results                                                                              | D      | planned     | `*/runs/`                                     |                                               |
| FR-20 | [P] Derived test status                                                                              | D      | in progress | `shared/src/status/`                          | Rules + tests done; not yet served by an API  |
| FR-21 | [P] Derived requirement status                                                                       | D      | in progress | `shared/src/status/`                          | Rules + tests done; not yet served by an API  |
| FR-22 | [P] Derived sprint progress/health                                                                   | D      | in progress | `shared/src/status/`                          | Rules + tests done; not yet served by an API  |
| FR-23 | [P] Live sprint board                                                                                | A      | planned     | `*/sprints/`                                  | Polling every 5 s (`shared/src/polling.ts`)   |
| FR-24 | [P] Execution history                                                                                | D      | planned     | `*/runs/`                                     | Reads `test_run_requirements`, step snapshots |

`*/x/` = `server/src/modules/x/` and `client/src/features/x/`.
