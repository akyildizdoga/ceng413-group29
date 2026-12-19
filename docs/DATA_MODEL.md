# Data model

Source of truth: `server/src/db/schema/` (Drizzle) → generated SQL `server/drizzle/0000_data_model.sql`. API shapes: `shared/src/contracts/`. Status rules: `shared/src/status/derive.ts`. If this page disagrees with the code, the code wins — fix this page.

Labels: **[I]** = instructor requirement (`PRODUCT.md`). **[P]** = project decision, approved by the team on 2026-12-15; not an instructor requirement.

## Tables

All ids are `uuid` (`gen_random_uuid()`), all times `timestamptz` in UTC. Every table except the link tables has `created_at` / `updated_at`.

| Table                   | Owner | Holds                                                                                                | Key constraints                                                                                                       |
| ----------------------- | ----- | ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `projects`              | B     | key, name, description, key counters `epic_seq` / `requirement_seq` / `test_case_seq`, `archived_at` | `key` unique, format `^[A-Z][A-Z0-9]{1,9}$`, immutable (Q8); counters ≥ 0                                             |
| `epics`                 | B     | key, title, description, priority, position, `archived_at`                                           | unique (project, key), (project, position)                                                                            |
| `requirements`          | B     | epic, key, title, description, priority, `archived_at`                                               | epic must be in the same project (composite FK); unique (project, key)                                                |
| `acceptance_criteria`   | B     | requirement, position, text                                                                          | unique (requirement, position); deleted with the requirement                                                          |
| `test_cases`            | C     | key, title, preconditions, priority, `copied_from_id`, `archived_at`                                 | unique (project, key)                                                                                                 |
| `test_steps`            | C     | test case, position, action, expected result                                                         | unique (test case, position)                                                                                          |
| `requirement_tests`     | C     | current requirement ↔ test links (many-to-many)                                                      | both ends in the same project (composite FKs)                                                                         |
| `sprints`               | A     | name, goal, start/end date, state, `started_at`, `completed_at`, generated `is_completed`            | end ≥ start; state and timestamps consistent; **one `active` sprint per project** (partial unique index)              |
| `sprint_requirements`   | A     | sprint membership, `sprint_completed` (copy of the sprint's `is_completed`)                          | both ends in the same project; **a requirement in at most one non-Completed sprint** (E12, see below)                 |
| `test_runs`             | D     | test case, optional sprint, state, `executed_by`, notes, `started_at`, `finished_at`                 | test case and sprint in the same project; `finished_at` set exactly when state ≠ `in_progress`; finished ≥ started    |
| `test_run_requirements` | D     | the requirements the test was linked to **when the run started**                                     | run and requirement in the same project; a requirement with run history cannot be deleted                             |
| `step_results`          | D     | per-step snapshot of action / expected text, outcome, actual result, comment, who / when             | unique (run, position); outcome + `recorded_by` + `recorded_at` set together; **failed needs an actual result** (E16) |

Enums: `priority` (critical, high, medium, low), `sprint_state` (planned, active, completed), `run_state` (in_progress, completed, aborted), `step_outcome` (passed, failed). The value lists live once in `shared/src/contracts/enums.ts`; the database enums are built from them.

Text limits (Q13, Zod only): names 120, titles 200, long text 10 000 characters. Blank names / titles / step text are also rejected by the database.

### Same-project rule

Every child row carries `project_id`, and each parent has `unique (id, project_id)`. A child points at its parent with a **composite foreign key** `(parent_id, project_id)`, so the database itself rejects, for example, a requirement under another project's epic or a link between two projects.

### One open sprint per requirement (E12)

Enforced by the database, no trigger and no service code needed:

1. `sprints.is_completed` is a stored generated column: `state = 'completed'`.
2. `sprint_requirements.sprint_completed` has a foreign key `(sprint_id, sprint_completed)` → `sprints (id, is_completed)` with `ON UPDATE CASCADE`, so it always equals the sprint's value and flips automatically when the sprint is completed.
3. A partial unique index on `sprint_requirements (requirement_id) WHERE sprint_completed = false` allows one open membership per requirement. Memberships of Completed sprints are kept and do not count.

Insert memberships with the default (`false`); adding a requirement to a Completed sprint is then refused by the foreign key, which also keeps Completed sprints read-only (E13). The sprint service maps the unique violation to `409 CONFLICT`. Tests: `server/src/db/schema.integration.test.ts` › "a requirement is in at most one non-completed sprint (E12)".

### Deleting and archiving (E11)

| Delete …                                                  | Result                                                                                           |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| project with any epic / requirement / test / sprint / run | refused (`restrict`) — archive it instead                                                        |
| epic with requirements                                    | refused — archive it instead                                                                     |
| requirement with run history (`test_run_requirements`)    | refused — archive it instead                                                                     |
| test case with runs                                       | refused — archive it instead                                                                     |
| requirement / test case without history                   | allowed; its criteria, steps, links and sprint memberships go with it (`cascade`)                |
| test step                                                 | allowed; old `step_results` keep their text snapshot, `step_id` becomes NULL                     |
| sprint                                                    | only Planned sprints (Q4, service rule); a sprint referenced by a run is refused by the database |
| test run / step result                                    | never (no API)                                                                                   |

Archiving sets `archived_at`; unarchiving clears it (Q3). Archived items are left out of status calculations (E10) but stay in history.

### Ordering

Epics, acceptance criteria and test steps have a `position`, 1…n, unique per parent. Change positions only with `appendPosition`, `reorderChildren` and `deleteChildAndRenumber` (`server/src/db/helpers.ts`). They lock the parent row first (`docs/INVARIANTS.md` § locking), then reorder in **one transaction, two phases**: first `position = -position - 1` (always ≤ −1, so no clash even with a stray 0), then the final 1…n. Tested in `server/src/db/helpers.integration.test.ts`.

### Keys (E18, Q12)

Keys are `<PROJECT>-EP-001`, `<PROJECT>-REQ-001`, `<PROJECT>-TC-001`. `nextKey(tx, projectId, kind)` (`server/src/db/helpers.ts`) increments the project's counter with `UPDATE projects SET requirement_seq = requirement_seq + 1 … RETURNING` inside the same transaction as the insert; the row lock serialises concurrent creates. Keys are never reused.

## Statuses — derived, never stored

The server reads runs and step results and calls the pure functions in `shared/src/status/derive.ts`. Nothing is cached, so a status can never be out of date.

| Function                  | Rule                                                                                                                        | Source             |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| `deriveRunOutcome`        | aborted → aborted; any failed step → failed (even mid-run); completed and all steps passed → passed; else in_progress       | [I] + E5           |
| `deriveTestStatus`        | latest non-aborted run by `started_at` decides; none → not_run; **current steps ≠ that run's step snapshot → not_run**      | [I] + E3, E5, E6   |
| `deriveRequirementStatus` | no (non-archived) tests → No Tests; any failed → Failed; all passed → Verified; else Waiting for Tests                      | [I] + E1, Q10, Q11 |
| `deriveSprintProgress`    | counts per requirement status, verified % (rounded down), health: empty / at_risk (any failed) / all_verified / in_progress | [P]                |

One shared status per requirement across sprints (Q5): it comes from the latest runs, whatever sprint they were tagged with.

### Changed steps make a test Not Run (E6)

"All steps passed → test passed" [I] must mean the test's **current** steps. `deriveTestStatus(runs, currentSteps)` compares the latest non-aborted run's snapshot (`step_results.action_snapshot` / `expected_snapshot`, ordered by `position`) with the test's current `test_steps` (`action` / `expected_result`, ordered by `position`), using `sameSteps`. Any difference — a step added, removed, edited or moved — makes the test **Not Run**, so its requirements fall to Waiting for Tests (or stay Failed because of another test) and the sprint loses that verification. Re-running the test on the new steps decides again; undoing the edit restores the old result.

- Applies whatever the latest run's outcome was (passed, failed or still in progress on the old steps).
- No version column: the comparison uses the snapshots every run already stores.
- History is never changed: old step results and `test_run_requirements` stay as recorded.
- Only step action and expected result count. Editing the title, preconditions or priority does not reset the status.
- Callers must pass both lists ordered by position. The comparison is exact (case and spaces count); input is trimmed by the Zod contracts before it is stored.

## Traceability (Q6)

Epic → requirement → (`requirement_tests`) → test case → steps → runs → step results.

**History is preserved** without versioning: when a run starts, the run service copies the test's current links into `test_run_requirements`, and every step's text into `step_results`. Later edits — unlinking a test, editing or deleting a step — do not change what a past run shows. Per-requirement history (`GET /requirements/:id/runs`) reads `test_run_requirements`, not the current links.

## Live updates

Required: statuses update without a page reload [I]. Plan (approved): the client polls every `STATUS_POLL_INTERVAL_MS` (5 s, `shared/src/polling.ts`) and refetches immediately after its own changes. SSE is optional and not planned for now.

## Simplifications and their limitations

Approved on 2026-12-15 to fit eight days and four people.

| Removed                                      | Consequence                                                                                                                                                                              |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Test-case version (`steps_version`)          | Replaced by comparing current steps with the latest run's snapshot (E6 above). Limitation: there is no version number to show, and an edit that is later undone restores the old result. |
| Sprint completion snapshot                   | A Completed sprint shows its requirements' **current** statuses, not the statuses at completion. Run history per sprint (`test_runs.sprint_id`) is still exact.                          |
| Optimistic concurrency (`expectedUpdatedAt`) | Last write wins: if two people edit the same item, the later save silently overwrites the earlier one.                                                                                   |
| Pagination                                   | List endpoints return every row. Fine for course-sized data; large projects would be slow.                                                                                               |
| Login                                        | `executed_by` / `recorded_by` are free-text names (Q2), not verified users.                                                                                                              |
| Sprint membership history                    | Removing a requirement from a sprint deletes the membership row; only runs keep their sprint tag.                                                                                        |

## Edge-case rules E1–E20 [P]

Project interpretations, not instructor requirements. ✅ = kept as written, ⚠️ = changed by the simplification above.

|     | Rule                                                                                                        | Where enforced                                 | Status                                                                                |
| --- | ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------- |
| E1  | A requirement with zero tests is **No Tests**, never Verified                                               | `deriveRequirementStatus`                      | ✅                                                                                    |
| E2  | A test case with zero steps cannot be executed                                                              | run service (D)                                | ✅                                                                                    |
| E3  | The latest run decides a test's status; older runs stay in history                                          | `deriveTestStatus`                             | ✅                                                                                    |
| E4  | Starting a new run after a pass → In Progress, requirement back to Waiting                                  | `deriveTestStatus` / `deriveRequirementStatus` | ✅                                                                                    |
| E5  | Aborted runs are ignored; the previous run applies                                                          | `deriveTestStatus`                             | ✅                                                                                    |
| E6  | Changing a test's steps after a run → Not Run; runs snapshot the step text                                  | `deriveTestStatus` + `step_results` snapshots  | ✅ Done by snapshot comparison instead of a version column (see above)                |
| E7  | Editing a test is blocked while a run is in progress                                                        | —                                              | ⚠️ Dropped: the run works on its own snapshot; an edit mid-run makes the test Not Run |
| E8  | Linking a new test to a Verified requirement drops it to Waiting                                            | follows from `deriveRequirementStatus`         | ✅                                                                                    |
| E9  | Many-to-many requirement ↔ test links; a failing test fails every linked requirement                        | `requirement_tests`                            | ✅                                                                                    |
| E10 | Archived tests and requirements are excluded from statuses but kept in history                              | services (callers of the derive functions)     | ✅                                                                                    |
| E11 | Anything with history is archived, never deleted                                                            | `restrict` foreign keys + services             | ✅                                                                                    |
| E12 | A requirement is in at most one non-Completed sprint                                                        | database (partial unique index, see above)     | ✅                                                                                    |
| E13 | One Active sprint per project; Completed is read-only; Planned → Active → Completed only (no reopening, D6) | partial unique index + sprint service          | ✅                                                                                    |
| E14 | Completing a sprint with unfinished items is allowed with a warning; final statuses are saved               | sprint service                                 | ⚠️ **Conflict:** "final statuses are saved" removed with the completion snapshot      |
| E15 | Two people may run the same test at once; the run started latest wins                                       | `deriveTestStatus`                             | ✅                                                                                    |
| E16 | A failed step requires an actual result                                                                     | Zod + database check                           | ✅                                                                                    |
| E17 | Archived project is read-only; an epic can't be archived while its requirements are in an Active sprint     | services (B)                                   | ✅                                                                                    |
| E18 | Keys from a per-project counter, locked in the same transaction; never reused                               | `projects.*_seq` + services                    | ✅                                                                                    |
| E19 | No Blocked / Skipped step results                                                                           | `step_outcome` enum                            | ✅                                                                                    |
| E20 | Store UTC, show local time                                                                                  | `timestamptz` + client                         | ✅                                                                                    |

## Design decisions Q2–Q20 [P]

| #   | Decision                                                                                                                                                        |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Q2  | `executed_by` / `recorded_by` are free text until login exists                                                                                                  |
| Q3  | Every archivable item can be unarchived                                                                                                                         |
| Q4  | Only Planned sprints can be deleted                                                                                                                             |
| Q5  | One status per requirement, from the latest runs; runs are tagged with the sprint they ran in                                                                   |
| Q6  | Superseded: historical traceability is required, kept through `test_run_requirements` and step snapshots                                                        |
| Q7  | A run's sprint is optional and, when given, must be the Active sprint                                                                                           |
| Q8  | A project's key cannot be changed                                                                                                                               |
| Q9  | Step outcomes are Pass / Fail only                                                                                                                              |
| Q10 | A test with a run in progress counts as "not run yet" → requirement Waiting                                                                                     |
| Q11 | A requirement without tests is No Tests                                                                                                                         |
| Q12 | Key formats `RIP-EP-001`, `RIP-REQ-001`, `RIP-TC-001`                                                                                                           |
| Q13 | Length limits: names 120, titles 200, long text 10 000                                                                                                          |
| Q14 | Archived requirements cannot be added to a sprint (422); archiving one already in a sprint keeps the membership, the board hides it (E10) — approved 2026-12-18 |
| Q15 | An Active sprint's name, goal and dates can be edited; only Completed sprints are read-only — approved 2026-12-18                                               |
| Q16 | Requirements can be removed from Planned and Active sprints; only the membership row is deleted, runs keep their sprint tag — approved 2026-12-18               |
| Q17 | A run cannot start on an archived test case (422); unarchive it first (Q3) — approved 2026-12-17                                                                |
| Q18 | A step can be recorded again while its run is in progress (the new result replaces the old); a finished run cannot be changed (422) — approved 2026-12-17       |
| Q19 | A run can be completed only when every step is recorded (422); it can be aborted at any time while in progress — approved 2026-12-17                            |
| Q20 | Recording a step, completing and aborting a run in an archived project → 422 (E17) — approved 2026-12-17                                                        |
