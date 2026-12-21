# Release readiness

A5 final integration report. **Tested commit: `fix/integration` `34a7a1c`** (2026-12-21) = `main` `94ab08a` (PR #33 – #37 merged) plus Stream D's shared sprint query (`23fc660`), a Dockerfile comment and documentation. Earlier rounds ran on `16397c0` and `8eeea79`. Nothing here means the release is deployed; the release owner builds and deploys on VibeHub.

**Recommendation: GO for deployment once the release owner confirms the VibeHub build architecture.** All 24 FRs are implemented and done; on the tested commit 625 tests pass in English and Turkish locales, both image architectures build with 0 HIGH / CRITICAL findings, the production smoke test passes 149 / 149 API checks on amd64 and arm64, browser round 5 passed the demo flow and the D-6 checks, and D-1 – D-6 are resolved. No release-blocking issue is open. Recommended before the demo: one rehearsal of the live board update without reloading the second window (round 5 did not observe it; round 1 did, on the same polling code).

## 1. Functional requirements

Allocation per `docs/FEATURES.md` ([P] interpretation of the instructor's FR groups). "API" = verified on the production image (§ 4); "UI" = code reviewed; "Browser" = manual rounds below (Chrome): rounds 1–3 before PR #33 – #36, round 4 on their changes, round 5 on the tested commit.

| FR    | Capability                        | Stream | API | UI (code)                | Browser (Chrome, rounds 1–5)                                                           |
| ----- | --------------------------------- | ------ | --- | ------------------------ | -------------------------------------------------------------------------------------- |
| 01–02 | Projects: create, edit, archive   | B      | ✅  | ✅                       | ✅ create, rename, archive / restore                                                   |
| 03–04 | Epics, priorities, ordering       | B      | ✅  | ✅                       | ✅ create, edit, archive / restore, drag reorder kept after reload                     |
| 05–07 | Requirements, criteria, filtering | B      | ✅  | ✅                       | ✅ (criteria reorder kept after reload; search, priority filter, workspace search)     |
| 08–13 | Test cases, steps, links, copy    | C      | ✅  | ✅ D-1 – D-4 fixed (§ 5) | ✅ create, edit, steps add / edit / reorder / delete, copy, archive / restore, link    |
| 14–17 | Sprints, membership, states       | A      | ✅  | ✅                       | ✅ create, start, edit, add requirement, complete (read-only)                          |
| 18–19 | Test runs and step results        | D      | ✅  | ✅ (real step count)     | ✅ (0 steps and empty "Executed by" block Start; actual result required on Fail)       |
| 20–21 | Derived test / requirement status | D      | ✅  | ✅                       | ✅ No Tests → Waiting → Failed → Verified; E6 (step edit → Waiting, history unchanged) |
| 22–23 | Sprint progress, health, board    | A (A4) | ✅  | ✅                       | ✅ At risk → 100 % verified, All verified                                              |
| 24    | Execution history                 | D      | ✅  | ✅                       | ✅ run list, step snapshot after edit, run tagged with the sprint                      |

FR-08 – FR-13 are marked done in `docs/FEATURES.md` (release owner approval, 2026-12-21, after round 4); all 24 FR rows are done.

### Manual browser test round 1 — 2026-12-20, Chrome (desktop), by a team member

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

### Manual browser test round 2 — 2026-12-20 / 21, Chrome (desktop), by a team member

Production image (`fix/integration` `f756b01`) on a new throw-away database, fictional data. Cross-checked against the server request log and the database of that session.

- ✅ Epic create, edit, archive and restore ("Include archived" shows Archived and Restore).
- ✅ Requirements (high / low priority); acceptance criteria added and reordered (↑ / ↓ disabled at the ends), order kept after reload.
- ✅ Requirement search, priority filter and Clear filters; workspace search (Cmd+K) opens the requirement.
- ✅ Test case created with a requirement link → requirement Waiting for Tests.
- ✅ Test case title edit; steps added, edited, reordered and deleted, order kept after reload.
- ✅ Copy (creates "(copy)" test cases); archive, "Include archived" and restore.
- ✅ Start run needs "Executed by"; run with all steps passed → Passed, read-only.
- ✅ Run history lists the runs; the step snapshot keeps the old text after the step was edited.
- ✅ E6: the step was edited after the passed run, so the test became Not Run and the requirement Waiting for Tests; the next passed run made it Verified. Sprints play no part in status derivation (`PRODUCT.md`, `shared/src/status/derive.ts`).
- ✅ Sprint created, started and edited.
- ✅ Traceability Matrix (workspace and project), dashboard, `/xyz` Not found page, dark mode kept after reload.
- ⚠️ D-4 seen again: raw `not_run` in the test case header.
- ⚠️ Epic reordering: the only control is the "⠿" drag handle next to the epic title on the project Epics page; no button or keyboard alternative (minor, Stream B).
- ⚠️ DevTools: 5 informational issues "A form field element should have an id or name attribute" (accessibility / autofill hint, non-blocking); 1 red issue seen intermittently on some pages, not investigated.
- Sprint steps first reported as passed had no matching server request; repeated in round 3.

### Manual browser test round 3 — 2026-12-21 (local time), Chrome, same session

Sprint steps repeated; checked against the server log and the database (times UTC).

- ✅ Requirement added to the Active sprint with "Add requirement" → "Add to sprint" (21:12:09); it lies in its own panel below "Requirements" on the sprint page.
- ⚠️ New passed run started 30 s later (21:12:39) is **not tagged with the sprint** (run history: Sprint "—"). Expected behaviour, not a defect: a run gets a sprint only when the tester picks the Active sprint in the Start run form's "Sprint" field, which defaults to "No sprint" (Q7 in `docs/DATA_MODEL.md`; `StartRunButton`, `runs.service.ts`). Sprint membership of the requirement does not tag runs, and statuses do not depend on it. Optional improvement for later (Stream D): preselect the Active sprint.
- ✅ Run started with Sprint = "sprint 1 (Active)" (21:20:57, Passed): tagged with the sprint; the sprint's run list shows it.
- ✅ Sprint completed with "Complete sprint" and the confirmation (21:22:32): Completed, 100 % verified, 1 requirement, read-only message; the membership is marked completed.
- ✅ Epic drag-and-drop reorder (21:24:57), order kept after reload; project rename, archive and restore (logged earlier in the session, now reported).
- Server log of the whole session: 0 requests with 4xx / 5xx.
- **Noted, not investigated:** one intermittent red DevTools issue on some pages, no functional impact seen.
- **Not browser-tested:** D-1 – D-3 (need request blocking); fixed afterwards in PR #35.

### Manual browser test round 4 — 2026-12-21 (local time), Chrome with Turkish locale, by a team member

Merged state (code as in `fix/integration` `8eeea79`, production image arm64) on a throw-away database, fictional data; checked against the server log.

- ✅ D-4: header shows "RIP-TC-001 · Not Run"; step Delete asks "Delete step …?", Cancel keeps the step.
- ✅ D-3: title edited, 15 s (three polling cycles) without saving, text kept; Save works.
- ✅ PR #36: "Manage Requirements" opens, a ticked requirement is added with "Save Changes"; Save is disabled without changes.
- ⚠️ **D-6 confirmed in the browser:** searching "login" or "RIP-REQ" finds RIP-REQ-001, but lowercase "rip-req" shows "No requirements found". Likely cause: the dialog compares with `toLocaleLowerCase()`, which under a Turkish locale turns "I" into dotless "ı", so "rip" does not match "RIP". Minor, user-facing on Turkish-locale browsers. Owner: B. **Fixed in PR #37** (§ 6a).
- Server log: two 404s from a tab still open on the previous throw-away database's project (expected); no other 4xx / 5xx.
- **Not browser-tested:** D-1 and D-2 (request blocking) and the archive / restore and unlink confirmations; covered by the automated tests of PR #35.

### Manual browser test round 5 — 2026-12-21 (local time), Chrome with Turkish locale, by a team member

Tested commit `34a7a1c`, production image (arm64) on a throw-away database, fictional data; every write below checked against the server log and the database (read-only). A first pass in the same session did not reach the server for the runs and the D-6 project and was repeated; only the repeated results are recorded.

- ✅ Steps 1–3 and 5–9 of `docs/DEMO.md`: project DEMO, epic, requirement DEMO-REQ-001, test case with two steps (Start run disabled at 0 steps, enabled after the first step), requirement linked, "Sprint 1" created, requirement added with "Manage Requirements", sprint started. Step 4 (acceptance criteria) not recorded on the server.
- ✅ Step 22: "Sprint 1" completed after confirming "Complete this sprint?" → Completed (done before the runs, so the runs used a second sprint).
- ✅ "Sprint 2" created, DEMO-REQ-001 added with "Manage Requirements", started.
- ✅ Run 1 (tester "QA Demo", Sprint = "Sprint 2"): step 1 Failed with actual result "error 500 on pay", step 2 Passed → run **Failed**, read-only. Sprint 2 board: DEMO-REQ-001 in Failed, 0 % verified, At risk.
- ✅ Run 2 (Sprint 2): both steps Passed → board shows **Verified** (1). Sprint 2 left Active.
- ⚠️ Live update not clearly observed this round: the board windows were opened or refreshed between the steps. Server log: the Sprint 2 board was polled about every 5 s (01:29 – 01:51 UTC) and fetched again 3 s after each run completed. The polling code (`client/src/api/useStatusQuery.ts`, `client/src/features/sprints/queries.ts`) is unchanged since round 1 (`23fc660`), where the other window updated within about 5 s.
- ✅ D-6 (project RIP, requirement RIP-REQ-001 "IŞIK AYARI", "Manage Requirements"): "rip-req", "RIP-REQ", "ışık" and "IŞIK" all find it. A title with "İ" ("izin") was not tested.
- ⚠️ Console: in one older private tab, opening Epics showed "Unexpected Application Error! Failed to fetch dynamically imported module …/assets/EpicsPage-_YiufqSv.js"; a hard reload (⇧⌘R) fixed it. Cause confirmed: that tab still ran the bundle of an earlier container (it also showed the "Add requirement" panel that PR #36 replaced); the current build's chunk is `EpicsPage-Ct-NlGHx.js`, and the server answers the missing file with the app page (200, `text/html`), which the browser cannot load as a module. Stale tab after a redeploy (§ 7), not a defect of this build. No other new red errors noticed.
- Server log: 0 warning or error lines; the only 4xx were 14 × 404 for a project and a sprint that do not exist in this database (stale tabs).
- **Not re-checked this round:** archive / restore and unlink confirmations, dashboard and Traceability Matrix details (passed in rounds 1–3), the actual-result-required check on Fail (round 1).

## 2. Automated tests and CI

- **Tested commit `34a7a1c`, 2026-12-21:** `npm run check` with `TEST_DATABASE_URL` → local `ripple_test`: lint, Prettier, TypeScript and build pass; **625 tests: shared 86, server 352, client 187; 0 failed, 0 skipped**, both with `LANG=en_US.UTF-8` (as on CI) and with the machine's `LANG=tr_TR.UTF-8` (database integration tests ran: they are skipped only without `TEST_DATABASE_URL`).
- D-6 (PR #37): the `ManageSprintRequirements` test that failed under `tr_TR` on 2026-12-21 now passes, and PR #37 adds Turkish-locale tests for ID search in both cases and Turkish title search.
- Earlier, 2026-12-21 on `8eeea79`: 624 tests under `en_US`; 623 / 624 under `tr_TR` (D-6).
- Earlier baseline, 2026-12-20 on `16397c0`: 611 tests (shared 86, server 352, client 173), 0 failed, 0 skipped.
- One earlier full run had 610 / 611: `TraceabilityPage` "shows membership and run-history errors…" is **timing-dependent** (3 of 6 runs failed). Cause: the test uses the app's query client (`retry: 1`), so the error state appears only after the 1 s retry delay, the same as the default `findAllByText` timeout. Test-only defect (D-5); fixed in PR #33 (the test uses its own query client without retries), no failure since.
- Warnings (tested commit): 32 jsdom lines "HTMLCanvasElement getContext not implemented" from `ParticleBackground` (the component handles a missing context; noise only); client bundle 542.66 kB > 500 kB (Vite advisory). No other warnings.
- GitHub checks on PR #32 head `4a71cad` (tested commit plus documentation), 2026-12-21: all 7 ✅ — Lint, typecheck, test, build · Docker image build and scan · Secret scan (gitleaks) · Dependency audit (npm) · CodeQL (2) · Dependency review; PR mergeable, no conflicts with `main`.
- GitHub checks on `16397c0` (push): Lint, typecheck, test, build ✅ · Docker image build and scan ✅ · Secret scan (gitleaks) ✅ · Dependency audit (npm) ✅ · Static analysis (CodeQL) ✅ · Dependency review skipped (runs on pull requests; ✅ on PR #31).

## 3. Docker and security

- No-cache builds of the tested commit, 2026-12-21 (earlier also on `16397c0` and `8eeea79`): **linux/amd64 ✅ and linux/arm64 ✅**; `busybox`, `busybox-binsh` and `ssl_client` upgraded 1.38.0-r9 → r13 on both; no `esbuild`, `drizzle-kit`, `tsx` or `vite` in the image.
- Trivy 0.77.0 (HIGH/CRITICAL, ignore-unfixed, vulnerabilities and secrets): **0 findings on both images** (2026-12-21, tested commit; earlier also on `16397c0` and `8eeea79`).
- BusyBox guard (PR #28): the same check run on the pinned base without the upgrade stops with exit 1 — a vulnerable build fails instead of shipping (`docs/DECISIONS.md`, 2026-12-18 and updates). Evidence from 2026-12-20 reused: the Dockerfile guard is unchanged since; both final builds upgraded to r13 and passed it.
- Runs as uid 1000 (`node`, checked on both final images); configuration only from environment variables.
- Secret scanning: Trivy secret scanner 0 findings on both images; gitleaks runs in CI on every push (status in the PR).
- **Known moderate alert (Dependabot, GHSA-67mh-4wv8-2f99, esbuild ≤ 0.24.2):** `esbuild@0.18.20` via `drizzle-kit@0.31.11` → `@esbuild-kit/esm-loader` → `@esbuild-kit/core-utils` (deprecated). Development dependency only; **not in the production image** (`npm ci --omit=dev`; `npm audit --omit=dev` = 0). The advisory concerns esbuild's own development server: no `serve` / `context` call exists in the repository, npm scripts, CI or `drizzle-kit`, and `drizzle-kit` itself loads only its patched `esbuild@0.25.12`. No newer stable `drizzle-kit` drops the dependency; an npm `overrides` entry (esbuild ^0.25) did not take effect in a lock-only trial and reshuffled 81 lock entries, so it was not applied before the freeze. **Decision:** `docs/DECISIONS.md` "Accepted dev-only findings" (Phase 0, 2026-12-12) covers these findings; **re-confirmed for this release by the release owner on 2026-12-21** (dev-only limitation kept). The alert is not dismissed. Rechecked on the tested commit: dependencies unchanged by PR #33 – #37, `npm audit` 4 moderate (all this chain), `npm audit --omit=dev` 0, latest stable `drizzle-kit` still 0.31.11 (1.0 only as release candidate). Follow-up after the release: try `drizzle-kit` 1.0 stable or the override in a separate PR with the full check.
- VibeHub build architecture: **not verified by A5** — it is not recorded in the repository and agents do not access VibeHub (team rule); the release owner confirms it before deployment. Both architectures pass.

## 4. Production image smoke test and database

Production image on a throw-away database; **retested 2026-12-21 on the tested commit, amd64 and arm64**, with the same results as on `16397c0` and `8eeea79` (PR #33 – #37 change only the client and docs; server, contracts and schema unchanged):

- `/healthz` 200, `/readyz` 200, `/api/v1/meta` `database: up`, unknown `/api` path → JSON 404, frontend served.
- SIGTERM: "draining in-flight requests" → "shutdown complete", exit 0; no error or warning log lines.
- **API checks: 149 / 149 passed on each architecture** — the `docs/DEMO.md` flow (No Tests → Waiting → Failed → Verified), E2, E5, E6, E10, E12, E13, E16, E17, Q17, Q19, copy with and without links, step delete and reorder, criteria reorder, link / unlink, archive / restore, filters and search, board progress and health, sprint edit and removal, project isolation.
- **Upgrade path from release 20261219.1** (`72d70ca`): its image created the schema; rows added there were read by the new image, which reported migrations up to date and continued the key sequence. Migrations and schema are unchanged since that release (only `0000_data_model.sql`), so this deploy changes no database structure (upgrade evidence from 2026-12-20 reused; schema files unchanged since `72d70ca`). **Rollback:** the previous image (release 20261219.1) uses the same schema, so rolling back the image needs no database change; production data is not touched by this release. Platform database backups: release owner.

## 5. Stream C (PR #30) review — D-1 – D-4 fixed in PR #35; D-3 and D-4 confirmed in the browser (round 4), D-1 and D-2 by tests

| ID  | Severity  | Finding                                                                                                                                                                                                                        | Owner | Status                                                                                           |
| --- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----- | ------------------------------------------------------------------------------------------------ |
| D-1 | Important | `TestCaseDetailPage` ignores a failed steps request: it shows "No steps" (and Start run stays disabled) instead of an error                                                                                                    | C     | Fixed (PR #35): steps error shown instead of the page                                            |
| D-2 | Important | Failed writes are silent: the shared notifications show successes only; save, archive, copy, step and link / unlink errors on the test case page, copy / archive on the list and unlink on the requirement panel are not shown | C     | Fixed (PR #35): every write error shown on the test case page, list and requirement panel        |
| D-3 | Important | The edit form is reset from every new `testCase` payload (5 s polling): a status or `updatedAt` change discards unsaved edits                                                                                                  | C     | Fixed (PR #35): draft kept while edited (`editDirty`), synced after save or on another test case |
| D-4 | Minor     | No confirmation before deleting a step, unlinking or archiving; the page subtitle shows the raw status value (`not_run`, confirmed in the browser)                                                                             | C     | Fixed (PR #35): confirmations for step delete, unlink, archive / restore; status label           |

PR #35 adds 255 lines of tests for these cases. D-3 is safe after a save: the update hook awaits the project refresh before the form syncs. PR #34 shows the linked requirements' acceptance criteria read-only on the test case page.

Verified: Start run receives the real step count; every write refreshes the project (`invalidateProject`); responses are parsed with the shared Zod schemas; copy, reorder, archive / restore and link / unlink persist (API).

## 6. Traceability Matrix (PR #31) — code review; workspace and project views passed in the browser (round 2)

- ✅ Shows the server-derived test status and the latest run outcome in separate columns; no status is computed in the client.
- ✅ Latest run skips aborted runs; archived tests are filtered out of links; requirements without tests stay visible.
- ✅ An expanded in-progress run refreshes every 5 s until it finishes; failed sprint-membership and run-history requests show "unavailable".
- ✅ D-5 fixed in PR #33 (§ 2).
- ⚠️ Limitation: one request per requirement (links) and per test (runs), repeated every 5 s; grows with the number of projects in the workspace view. Fine for course-sized data.

## 6a. Sprint membership dialog (PR #36) — code review, tests and browser round 4

- ✅ "Manage Requirements" (sprint page and workspace sprint board, hidden for Completed sprints) replaces the single "Add to sprint" panel: search, epic filter, multi-select, one "Save Changes".
- ✅ Uses the existing membership endpoints; additions run before removals, and a failed addition (for example E12) stops the save, reloads the membership and shows the error.
- ⚠️ Not atomic: a save with several changes is several requests, so a failure part-way leaves the earlier changes saved (shown after the reload).
- ✅ D-6 fixed in PR #37 (B): IDs are compared with `toLowerCase()` (locale-independent), titles with the browser locale, so "rip-req" and "RIP-REQ" find RIP-REQ-001 and "ışık" finds "Işık" under a Turkish locale (tests; confirmed in browser round 5). Remaining edge cases in § 7.
- Minor: `client/src/features/sprints/AddRequirementPanel.tsx` is no longer used (owner B, cleanup after the release).

## 7. Known limitations

- No login: tester names are free text (optional scope not implemented); no attachments, no AI features.
- Live updates by polling every 5 s while the tab is visible; other browsers are not instant. No SSE.
- No pagination; last write wins (no optimistic concurrency).
- A Completed sprint shows current requirement statuses, not those at completion.
- After D-6 (PR #37), in Turkish-locale browsers only: a lowercase search for an English title with a capital "I" ("invoice" for "INVOICE") or an ID typed with a Turkish "İ" does not match; Latin-letter IDs and Turkish titles match.
- One intermittent red DevTools issue seen in round 2, not investigated; no functional impact seen; not noticed in round 5.
- A browser tab opened before a redeploy keeps the old bundle: opening a page whose code chunk no longer exists shows "Failed to fetch dynamically imported module" (the server answers the missing `/assets/` file with the app page). A reload fixes it (round 5). Accepted for this release; reload open tabs after a deployment.
- Plain `http://` is not redirected to HTTPS by the platform (`docs/DECISIONS.md`, pending).
- Local `http://` in Safari shows a blank page: the server's helmet defaults send `upgrade-insecure-requests` and HSTS, Safari then requests the scripts over HTTPS. Not an issue over HTTPS (VibeHub); use Chrome or Firefox locally. Changing the headers for local use would be an infrastructure change (Stream A, needs approval).

## 8. Documentation status

| Item                   | Status                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/FEATURES.md`     | All 24 FR rows done; FR-08 – FR-13 approved by the release owner (2026-12-21)                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `README.md`            | Project status and Team Contributions (PR #33 – #37 added) updated                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `docs/API.md`          | Stale "planned" table removed; `GET /requirements/:id/trace` documented as not implemented                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Names in the repo      | Team policy (2026-12-21): member names are allowed in `README.md` and `docs/AI_USAGE_LOG.md`; code and technical documentation use stream IDs (`docs/DECISIONS.md`, `docs/MODULES.md` updated).                                                                                                                                                                                                                                                                                                                                          |
| `docs/AI_USAGE_LOG.md` | 64 rows, all with 7 cells, newest first, no exact duplicates; PR #37 recorded. Attribution corrected with the authors' answers (2026-12-21): the Stream B row is now "F-02b dark mode (commit 1f17ffc)" (confirmed by its author from git history and the Codex conversation); İrem's PR #11 (`d2ef460`, toggle) and PR #25 (`35ce8a2`, surfaces) have their own rows, with the tool marked unconfirmed (likely GitHub Copilot and OpenAI Codex) and no AI mistake or review details invented; PR #35 confirmed as OpenAI Codex (GPT-6). |

## 9. Release notes (draft)

- Projects and epics: create, edit, archive / restore, epic priorities and ordering; workspace-wide and project views.
- Functional requirements with ordered acceptance criteria, combined filters and search.
- Test cases with ordered steps, requirement links, copying (with or without links), archive / restore; confirmations for destructive actions; linked acceptance criteria shown on the test case.
- Sprints: create, edit, add / remove requirements in one dialog with search (ID and title) and epic filter, Planned → Active → Completed, one Active sprint per project, Completed sprints read-only.
- Test execution: start a run, record pass / fail per step (actual result required on fail), complete or abort.
- Derived statuses: test Passed / Failed / Not Run; requirement Verified / Failed / Waiting for Tests / No Tests.
- Live sprint board with progress and health; project dashboard; Traceability Matrix from epic to latest run.
- Execution history per test case, requirement and sprint, with step snapshots kept after edits.
- Statuses refresh immediately after your own changes and within about 5 s in other open browsers; light and dark mode.

## 10. Conditions for GO

1. ✅ Browser round 5 (§ 1) on the tested commit by a team member (2026-12-21): demo flow Failed → Verified and D-6 passed; live update without reload not observed this round (rehearse before the demo).
2. PR #32 reviewed, all GitHub checks green and no conflicts with `main` (✅ checks and no conflicts on `4a71cad`; review open).
3. VibeHub build architecture confirmed by the release owner before deployment (§ 3, § 12).

Done: browser rounds 1–5; D-1 – D-4 fixed (PR #35), D-5 (PR #33), D-6 (PR #37); FR-08 – FR-13 approved as done and the esbuild decision re-confirmed by the release owner (2026-12-21); final automated, image, security and smoke checks on `34a7a1c` (2026-12-21). Minor limitations in § 7 accepted for this release.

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
