# Ripple — product intent

Ripple manages projects, epics, functional requirements, acceptance criteria, sprints, test cases, test steps, test execution and live status tracking, with full traceability from epic to requirement to test case to step to result.

Course: CENG413 Fall 2026, Group 29, Okan University.

Labels: **[I]** = stated by the instructor. **[P]** = our proposed interpretation, not an explicit instructor requirement — to be confirmed with the team (and instructor where noted) before the matching feature phase.

## Roles [I]

| Role             | Responsibilities                              |
| ---------------- | --------------------------------------------- |
| Manager / PM     | Projects, epics, sprints                      |
| Business Analyst | Functional requirements, acceptance criteria  |
| QA Analyst       | Test cases and steps, test execution, results |

## Required scope [I]

| Group         | Scope                                                                                |
| ------------- | ------------------------------------------------------------------------------------ |
| FR-01 – FR-04 | Project and epic management: creation, editing, archiving, epic priorities           |
| FR-05 – FR-08 | Functional requirements, acceptance criteria, filtering, linked tests                |
| FR-09 – FR-13 | Test cases linked to requirements, ordered test steps, copying test cases            |
| FR-14 – FR-17 | Sprint creation, adding/removing requirements, sprint states                         |
| FR-18 – FR-24 | Test execution, step results, derived statuses, live sprint board, execution history |

Individual FR definitions [P]: see `docs/FEATURES.md`.

## Status rules [I]

- If any test step fails, the test fails.
- If all test steps pass, the test passes.
- All tests linked to a requirement pass → requirement **Verified**.
- Any linked test fails → requirement **Failed**.
- Some tests not run yet and none failed → requirement **Waiting for Tests**.
- Requirement and sprint statuses update immediately when test results change.
- Full traceability: epic → requirement → test case → step → result.

## Project rules for unspecified cases [P]

Approved by the team on 2026-12-15. These are **our** interpretations, not instructor requirements. Highlights:

- A requirement with no linked tests is **No Tests**, never Verified.
- A test with zero steps cannot be executed.
- The latest non-aborted run of a test decides its status; older runs stay in history.
- Runs keep a snapshot of the step text and of the linked requirements, so history stays accurate after edits.
- If a test's steps change after its latest run (added, removed, edited or reordered), the test is **Not Run** until it is run again: "all steps passed" must mean the current steps.
- A requirement is in at most one sprint that is not Completed.
- Records with execution history are archived, never deleted.
- One Active sprint per project; Planned → Active → Completed.
- Sprints (approved 2026-12-18): a Completed sprint is read-only; an Active sprint's name, goal and dates can still be edited; requirements can be removed from an Active sprint; archived requirements cannot be added to a sprint.
- Test runs (approved 2026-12-17): a run cannot start on an archived test case (unarchive it first); a step can be recorded again while its run is in progress (the new result replaces the old); a finished run cannot be changed; a run can be completed only when every step is recorded and can be aborted at any time while in progress; recording a step, completing and aborting a run are refused in an archived project.
- A failed step requires an actual-result description.
- Statuses refresh by polling every few seconds and immediately after the user's own changes.

Full list (E1–E20 with conflicts flagged, decisions Q2–Q20, simplifications and their limitations): `docs/DATA_MODEL.md`.

## Optional features [I] — only after the mandatory scope works

- Custom login and project-level role-based permissions (no platform SSO).
- Persistent evidence attachments with file size and type validation.
- AI-assisted priority suggestions, test case generation and sprint summaries, with human accept/reject (own server-side API key; no platform AI Gateway).
