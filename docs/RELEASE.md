# Release readiness

A5 final integration report. Tested commit: `main` `16397c0` (PR #31 merged), with `fix/integration` on top. Nothing here means the release is deployed; the release owner builds and deploys on VibeHub.

**Recommendation: NO-GO until the conditions in § 10 are met.** Server, database, image and security checks pass, and the main demo flow passed in a browser (§ 1); parts of the browser checklist are still pending and Stream C has three open UI defects.

## 1. Functional requirements

Allocation per `docs/FEATURES.md` ([P] interpretation of the instructor's FR groups). "API" = verified on the production image (§ 4); "UI" = code reviewed; "Browser" = manual test below.

| FR    | Capability                        | Stream | API | UI (code)            | Browser (2026-12-20, Chrome)                                       |
| ----- | --------------------------------- | ------ | --- | -------------------- | ------------------------------------------------------------------ |
| 01–02 | Projects: create, edit, archive   | B      | ✅  | ✅                   | Create ✅; edit, archive pending                                   |
| 03–04 | Epics, priorities, ordering       | B      | ✅  | ✅                   | Create ✅; edit, reorder, archive pending                          |
| 05–07 | Requirements, criteria, filtering | B      | ✅  | ✅                   | Create and 2 criteria ✅; criteria reorder, filters pending        |
| 08–13 | Test cases, steps, links, copy    | C      | ✅  | ⚠️ D-1 – D-4 (§ 5)   | Create, 3 steps, link ✅; edit, reorder, copy, unlink pending      |
| 14–17 | Sprints, membership, states       | A      | ✅  | ✅                   | Create, add requirement, start ✅; complete pending                |
| 18–19 | Test runs and step results        | D      | ✅  | ✅ (real step count) | ✅ (Start run disabled at 0 steps; actual result required on Fail) |
| 20–21 | Derived test / requirement status | D      | ✅  | ✅                   | ✅ No Tests → Waiting → Failed → Verified                          |
| 22–23 | Sprint progress, health, board    | A (A4) | ✅  | ✅                   | ✅ At risk → 100 % verified, All verified                          |
| 24    | Execution history                 | D      | ✅  | ✅                   | Pending                                                            |

FR-08 – FR-13 stay "in progress" in `docs/FEATURES.md` until Stream C answers on D-1 – D-3.

### Manual browser test — 2026-12-20, Chrome (desktop), by a team member

Production image (`fix/integration` `23fc660`) on a throw-away database, fictional data.

- ✅ Project, epic, requirement and two acceptance criteria created.
- ✅ Test case with three steps; at 0 steps Start run is disabled with a hint, enabled after the first step.
- ✅ Test case ↔ requirement link; requirement No Tests → Waiting for Tests.
- ✅ Sprint created, requirement added, sprint started.
- ✅ Run: actual result required on Fail; Complete disabled while a step is unrecorded; outcome Failed; finished run read-only.
- ✅ Requirement, sprint board (At risk) and dashboard show Failed.
- ✅ Second run with all steps passed: Verified; board 100 % verified, All verified.
- ✅ Two windows (normal + private): a new run in one window turned the requirement Verified → Waiting in the other within about 5 s without reload; aborting it turned it back to Verified.
- ✅ Dark mode (kept after reload) and narrow screen layout.
- ⚠️ D-4 confirmed: the raw value `not_run` under the test case title.
- ⚠️ Safari with local `http://`: blank page (§ 7); Chrome works.
- **Pending:** D-1 – D-3 (need request blocking), completing a sprint, run history pages, Traceability Matrix details, edit / archive / reorder / copy / unlink / filter flows, browser console errors.

## 2. Automated tests and CI

- `npm run check` with `TEST_DATABASE_URL` → local `ripple_test`, 2026-12-20: lint, Prettier, TypeScript and build pass; **611 tests: shared 86, server 352, client 173; 0 failed, 0 skipped** (database integration tests ran: they are skipped only without `TEST_DATABASE_URL`).
- One earlier full run had 610 / 611: `TraceabilityPage` "shows membership and run-history errors…" is **timing-dependent** (3 of 6 runs failed). Cause: the test uses the app's query client (`retry: 1`), so the error state appears only after the 1 s retry delay, the same as the default `findAllByText` timeout. Test-only defect (D-5).
- Warnings: jsdom "HTMLCanvasElement getContext not implemented" from `ParticleBackground` (the component handles a missing context; noise only); client bundle 524 kB > 500 kB (Vite advisory).
- GitHub checks on `16397c0` (push): Lint, typecheck, test, build ✅ · Docker image build and scan ✅ · Secret scan (gitleaks) ✅ · Dependency audit (npm) ✅ · Static analysis (CodeQL) ✅ · Dependency review skipped (runs on pull requests; ✅ on PR #31).

## 3. Docker and security

- No-cache builds, 2026-12-20: **linux/amd64 ✅ and linux/arm64 ✅**; `busybox`, `busybox-binsh` and `ssl_client` upgraded 1.38.0-r9 → r13 on both.
- Trivy 0.77.0 (HIGH/CRITICAL, ignore-unfixed, vulnerabilities and secrets): **0 findings on both images**.
- BusyBox guard (PR #28): the same check run on the pinned base without the upgrade stops with exit 1 — a vulnerable build fails instead of shipping (`docs/DECISIONS.md`, 2026-12-18 and updates).
- Runs as uid 1000 (`node`); configuration only from environment variables.
- **Known moderate alert (Dependabot, GHSA-67mh-4wv8-2f99, esbuild ≤ 0.24.2):** `esbuild@0.18.20` via `drizzle-kit@0.31.11` → `@esbuild-kit/esm-loader` → `@esbuild-kit/core-utils` (deprecated). Development dependency only; **not in the production image** (`npm ci --omit=dev`; `npm audit --omit=dev` = 0). The advisory concerns esbuild's own development server, which the project does not use. No newer stable `drizzle-kit` drops the dependency. A possible fix (an npm `overrides` entry to esbuild ^0.25) was proposed and not applied; decision pending with the release owner. The alert is not dismissed.
- VibeHub build architecture: **to be confirmed by the release owner** (both architectures pass today).

## 4. Production image smoke test and database

Production image (amd64) on a throw-away database:

- `/healthz` 200, `/readyz` 200, `/api/v1/meta` `database: up`, unknown `/api` path → JSON 404, frontend served.
- SIGTERM: "draining in-flight requests" → "shutdown complete", exit 0; no error or warning log lines.
- **API checks: 149 / 149 passed** — the `docs/DEMO.md` flow (No Tests → Waiting → Failed → Verified), E2, E5, E6, E10, E12, E13, E16, E17, Q17, Q19, copy with and without links, step delete and reorder, criteria reorder, link / unlink, archive / restore, filters and search, board progress and health, sprint edit and removal, project isolation.
- **Upgrade path from release 20261219.1** (`72d70ca`): its image created the schema; rows added there were read by the new image, which reported migrations up to date and continued the key sequence. Migrations and schema are unchanged since that release (only `0000_data_model.sql`), so this deploy changes no database structure. Backups and rollback of the platform database: release owner.

## 5. Stream C (PR #30) review — code review; D-4 confirmed in the browser, D-1 – D-3 pending

| ID  | Severity  | Finding                                                                                                                                                                                                                        | Owner |
| --- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----- |
| D-1 | Important | `TestCaseDetailPage` ignores a failed steps request: it shows "No steps" (and Start run stays disabled) instead of an error                                                                                                    | C     |
| D-2 | Important | Failed writes are silent: the shared notifications show successes only; save, archive, copy, step and link / unlink errors on the test case page, copy / archive on the list and unlink on the requirement panel are not shown | C     |
| D-3 | Important | The edit form is reset from every new `testCase` payload (5 s polling): a status or `updatedAt` change discards unsaved edits                                                                                                  | C     |
| D-4 | Minor     | No confirmation before deleting a step, unlinking or archiving; the page subtitle shows the raw status value (`not_run`, confirmed in the browser)                                                                             | C     |

Verified: Start run receives the real step count; every write refreshes the project (`invalidateProject`); responses are parsed with the shared Zod schemas; copy, reorder, archive / restore and link / unlink persist (API).

## 6. Traceability Matrix (PR #31) — code review, browser pending

- ✅ Shows the server-derived test status and the latest run outcome in separate columns; no status is computed in the client.
- ✅ Latest run skips aborted runs; archived tests are filtered out of links; requirements without tests stay visible.
- ✅ An expanded in-progress run refreshes every 5 s until it finishes; failed sprint-membership and run-history requests show "unavailable".
- ⚠️ D-5 (Important, test only): timing-dependent test (§ 2). Owner: B (A4).
- ⚠️ Limitation: one request per requirement (links) and per test (runs), repeated every 5 s; grows with the number of projects in the workspace view. Fine for course-sized data.

## 7. Known limitations

- No login: tester names are free text (optional scope not implemented); no attachments, no AI features.
- Live updates by polling every 5 s while the tab is visible; other browsers are not instant. No SSE.
- No pagination; last write wins (no optimistic concurrency).
- A Completed sprint shows current requirement statuses, not those at completion.
- Plain `http://` is not redirected to HTTPS by the platform (`docs/DECISIONS.md`, pending).
- Local `http://` in Safari shows a blank page: the server's helmet defaults send `upgrade-insecure-requests` and HSTS, Safari then requests the scripts over HTTPS. Not an issue over HTTPS (VibeHub); use Chrome or Firefox locally. Changing the headers for local use would be an infrastructure change (Stream A, needs approval).

## 8. Documentation status

| Item                   | Status                                                                                                                                                                                                                                                                                              |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/FEATURES.md`     | FR-08 – FR-13 deliberately kept "in progress" until browser validation                                                                                                                                                                                                                              |
| `README.md`            | Project status, BusyBox note and Team Contributions updated (A5)                                                                                                                                                                                                                                    |
| `docs/API.md`          | Stale "planned" table removed; `GET /requirements/:id/trace` documented as not implemented                                                                                                                                                                                                          |
| Names in the repo      | `docs/MODULES.md` says people's names stay out of the repository, while `README.md` (Team, Team Contributions, requested for A5) and `docs/AI_USAGE_LOG.md` name members — team decision needed                                                                                                     |
| `docs/AI_USAGE_LOG.md` | No duplicate rows (13 removed in PR #27, no unique row lost). Open, owners to fix: 5 "Stream B" rows have 5 of 7 cells; 8 entries are free-text sections below the table without a member; rows not strictly newest first; no entry for PR #25 (dark mode surfaces) — to be confirmed by its author |

## 9. Release notes (draft)

- Projects and epics: create, edit, archive / restore, epic priorities and ordering; workspace-wide and project views.
- Functional requirements with ordered acceptance criteria, combined filters and search.
- Test cases with ordered steps, requirement links, copying (with or without links), archive / restore.
- Sprints: create, edit, add / remove requirements, Planned → Active → Completed, one Active sprint per project, Completed sprints read-only.
- Test execution: start a run, record pass / fail per step (actual result required on fail), complete or abort.
- Derived statuses: test Passed / Failed / Not Run; requirement Verified / Failed / Waiting for Tests / No Tests.
- Live sprint board with progress and health; project dashboard; Traceability Matrix from epic to latest run.
- Execution history per test case, requirement and sprint, with step snapshots kept after edits.
- Statuses refresh immediately after your own changes and within about 5 s in other open browsers; light and dark mode.

## 10. Conditions for GO

1. Remaining browser checks (§ 1 Pending) passed by a team member; the main flow, two-window live update and light / dark mode already passed.
2. D-1, D-2 and D-3 fixed by Stream C, or accepted in writing by the team as known limitations.
3. D-5 fixed (test only).
4. Decision recorded on the esbuild alert (§ 3).
5. FR-08 – FR-13 set to done in `docs/FEATURES.md` after 1–2.

## 11. Market listing (proposal — not published)

- **Name:** Ripple
- **Tagline:** Requirements, sprints and tests — traced from epic to result.
- **Description:** Ripple keeps product requirements, sprints and testing in one place. Analysts write requirements with acceptance criteria under epics; QA links test cases with ordered steps and records each run step by step. Ripple derives every status from real results — a requirement is Verified only when all its linked tests pass — and the sprint board, dashboard and Traceability Matrix follow within seconds. Full history shows who ran what, when, and against which version of the steps.
- **Tags:** requirements, test management, QA, sprints, traceability, agile

No login, AI or attachment features are claimed.

## 12. Deployment and post-deployment checklist (release owner)

| #   | Step                                                                     | Done |
| --- | ------------------------------------------------------------------------ | ---- |
| 1   | Final merged `main` commit recorded; A5 PR merged after review           | ☐    |
| 2   | All GitHub checks green on that commit (including the image scan)        | ☐    |
| 3   | VibeHub build architecture confirmed; build from that commit             | ☐    |
| 4   | Every build scan step's log reviewed; security gate passed               | ☐    |
| 5   | Deploy the approved image with release notes                             | ☐    |
| 6   | `/healthz` and `/readyz` 200; pod ready, no restarts                     | ☐    |
| 7   | `/api/v1/meta` reports `database: up`                                    | ☐    |
| 8   | Public HTTPS URL loads the app                                           | ☐    |
| 9   | Live demo (`docs/DEMO.md`) with fictional data on the public app         | ☐    |
| 10  | Market page created and published (team approval)                        | ☐    |
| 11  | Submission package ready (repository link, live URL, docs, AI usage log) | ☐    |
