# Demo scenario

Reproducible walk-through of Ripple's mandatory scope: a requirement goes **Failed**, then **Verified**, and the sprint board, dashboard and Traceability Matrix follow. All data below is fictional. Verification status: § Verification.

## Setup

Requirements: Node.js 24, npm, Docker Desktop. Install and local database: `README.md` § Getting started (macOS / Linux and Windows PowerShell commands, and the `npx -y npm@11 ci` workaround for an old npm).

Production build on the local database:

```bash
npm ci
docker compose -p ripple up -d --wait
npm run build && npm start          # http://localhost:8080
```

Or the production image on a throw-away database (never the shared VibeHub database):

```bash
docker build -t ripple-demo .
docker compose -p ripple exec -T postgres psql -U postgres -c "CREATE DATABASE ripple_demo"
docker run --rm --name ripple-demo --network ripple_default -p 127.0.0.1:8080:8080 \
  -e DATABASE_URL="<local URL with host postgres:5432 and database ripple_demo>" ripple-demo
```

Check: `GET /healthz` → `{"status":"ok"}`, `GET /readyz` → `{"status":"ready"}`, `GET /api/v1/meta` → `"database":"up"`. Afterwards drop only `ripple_demo`.

## Demo data

| Record      | Value                                                                           |
| ----------- | ------------------------------------------------------------------------------- |
| Project     | key `DEMO`, name "Demo Bookstore"                                               |
| Epic        | "Checkout", priority High                                                       |
| Requirement | "Guest can pay by card", priority High                                          |
| Criteria    | 1. "Valid card is accepted" · 2. "Declined card shows an error"                 |
| Test case   | "Pay with a valid card", precondition "Cart has one book"                       |
| Steps       | 1. Open checkout → Payment form shown · 2. Enter card and pay → Order confirmed |
| Sprint      | "Sprint 1", goal "Checkout ready", today → +14 days                             |
| Tester      | "QA Demo"                                                                       |

## Scenario

The instructor's required flow — create a project, a requirement and a test, assign the requirement to a sprint, execute the test, fail a step and show the live board update — is steps 1, 3, 5–13 and 16 together with § Live updates.

| #   | Action (UI)                                                            | Expected result                                                                     | Rule       |
| --- | ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ---------- |
| 1   | Projects → create the project                                          | Project appears; opening it shows the project dashboard                             | FR-01      |
| 2   | Epics → create the epic                                                | Epic listed with priority High                                                      | FR-03, 04  |
| 3   | Requirements → create the requirement under "Checkout"                 | Requirement listed with its key and status **No Tests**                             | FR-05      |
| 4   | Requirement detail → add the two acceptance criteria                   | Criteria numbered 1, 2                                                              | FR-06      |
| 5   | Test cases → create the test case; on its page add steps 1 and 2       | Steps in order 1, 2; Start run is disabled until the first step exists              | FR-09, 11  |
| 6   | Test case page → link the requirement                                  | Link shown on both pages; requirement **Waiting for Tests**                         | FR-08, 09  |
| 7   | Sprints → create "Sprint 1"                                            | Sprint listed as Planned                                                            | FR-14      |
| 8   | Sprint → "Manage Requirements" → tick the requirement → "Save Changes" | Requirement in the sprint; adding it to a second open sprint is refused             | FR-15, E12 |
| 9   | Start the sprint                                                       | Sprint Active; starting another sprint of the project is refused                    | FR-17, E13 |
| 10  | Test case → Start run (tester "QA Demo", field Sprint = "Sprint 1")    | Run page opens with copies of both steps                                            | FR-18      |
| 11  | Step 2 → Fail without an actual result, then with "Error 500 on pay"   | First refused (actual result required); then accepted                               | FR-19, E16 |
| 12  | Step 1 → Pass                                                          | Complete is possible only once every step is recorded                               | Q19        |
| 13  | Complete the run                                                       | Run outcome **Failed**; the run is read-only                                        | FR-19      |
| 14  | Test case page                                                         | Test status **Failed**                                                              | FR-20      |
| 15  | Requirement page                                                       | Requirement status **Failed**                                                       | FR-21      |
| 16  | Sprint board                                                           | Requirement in the Failed column                                                    | FR-23      |
| 17  | Sprint progress / health and project dashboard                         | 0 % verified, health At risk                                                        | FR-22      |
| 18  | Run history on the test case, requirement and sprint pages             | The failed run with tester, time and sprint; its link opens the step snapshot       | FR-24      |
| 19  | Start a new run, pass both steps, complete                             | Run outcome **Passed**                                                              | FR-18, 19  |
| 20  | Requirement page                                                       | Requirement **Verified** (all linked tests passed)                                  | FR-21      |
| 21  | Sprint board, dashboard, Traceability Matrix                           | Verified column; 100 %, health All verified; matrix shows Passed and the latest run | FR-22, 23  |
| 22  | "Complete sprint", then confirm in "Complete this sprint?"             | Sprint Completed; editing, adding and removing requirements are refused (read-only) | FR-17      |

Traceability to show: Epic → Requirement (detail page) → linked Test Case → its ordered Steps → Run page with each step's result and actual result; the same chain in one view in the Traceability Matrix.

## Live updates (two browsers)

1. Before step 10, open the sprint board in browser B (a second window or a private window) and keep it visible.
2. In browser A, run steps 10–13: fail step 2 and complete the run.
3. A updates as soon as the write succeeds (query invalidation).
4. B moves the requirement to the **Failed** column on its next poll, within about **5 seconds** while the tab is visible. Not instant.
5. Repeat with step 19 in A: B moves the requirement to **Verified** the same way.

## Optional checks

- Aborting a run does not change the requirement's status (an aborted run does not count).
- Editing a step after a run makes the test **Not Run** and the requirement **Waiting for Tests**; the old run still shows the original step text (matrix: derived status Not Run, latest run outcome unchanged).
- An archived project is read-only; its data can still be read.
- Light and dark mode: header toggle; the choice survives a reload.

## Verification

- 2026-12-20, `main` `16397c0`, production image on a throw-away database: the API equivalent of steps 1–22 plus the optional checks passed (149 / 149 API checks, including E2, E5, E6, E10, E12, E13, E16, E17, Q17, Q19, copy, reorder, link / unlink, archive / restore and project isolation). These are API checks, not a browser run.
- 2026-12-20, `fix/integration` `23fc660`, production image, **Chrome** (desktop), manual run by a team member:
  - ✅ Steps for project, epic, requirement with two criteria, test case with three steps (Start run disabled at 0 steps), link (No Tests → Waiting), sprint create / add / start.
  - ✅ First run: actual result required on Fail, Complete disabled while a step is unrecorded, outcome Failed, run read-only; requirement, board (At risk) and dashboard show Failed.
  - ✅ Second run all passed: Verified; board 100 % verified, All verified.
  - ✅ Two windows (normal + private): new run → other window Verified → Waiting within about 5 s; abort → Verified again.
  - ✅ Dark mode kept after reload; narrow screen layout.
  - ⚠️ Raw `not_run` under the test case title (D-4 in `docs/RELEASE.md`).
  - ⚠️ Safari on local `http://` shows a blank page (`docs/RELEASE.md` § 7); use Chrome or Firefox locally.
- 2026-12-20 / 21, `fix/integration` `f756b01`, production image, **Chrome** (desktop), round 2 by a team member, checked against the server log:
  - ✅ Epic edit / archive / restore; criteria reorder; requirement search, filters and workspace search; test case edit, step edit / reorder / delete, copy, archive / restore, link.
  - ✅ Run history and step snapshot after a step edit; E6 (edited step → Waiting for Tests until the next run).
  - ✅ Traceability Matrix (workspace and project), dashboard, Not found page, dark mode after reload.
  - ⚠️ D-4 again; epic reorder is drag-only (handle "⠿" on the project Epics page); 5 informational form-field issues and 1 intermittent red issue in DevTools.
- 2026-12-21, round 3 (same session): ✅ step 8, requirement added with "Add to sprint" (panel below "Requirements" on the sprint page); ✅ step 10, run started with Sprint = "sprint 1 (Active)" is tagged with the sprint (a run left at "No sprint" is not — expected, Q7); ✅ step 22, sprint completed after confirming "Complete this sprint?": Completed, 100 % verified, read-only.
- 2026-12-21, round 3: ✅ epic drag-and-drop reorder kept after reload; ✅ project rename, archive and restore.
- **Open:** one intermittent red DevTools issue (noted, not investigated).
- 2026-12-21, `fix/integration` with `main` `6514d43` merged (PR #33 – #36), production image (amd64) on a throw-away database: the 149 API checks passed again; server and schema are unchanged by these PRs. These are API checks, not a browser run.
- 2026-12-21, browser round 4 on the merged state, Chrome with Turkish locale: ✅ step 8 with "Manage Requirements" (Save disabled without changes); ✅ "Not Run" label and step delete confirmation; ✅ unsaved title kept through polling. ⚠️ D-6: in the dialog, lowercase "rip-req" finds nothing under a Turkish locale; type the key in uppercase or search by title during the demo.
- **Not browser-tested:** D-1 / D-2 error cases (automated tests only); archive / restore and unlink confirmations not re-checked.
- 2026-12-21, tested commit `34a7a1c` (`main` `94ab08a` with PR #37 merged): 625 automated tests pass in English and Turkish locales; production image (amd64 and arm64) passes the 149 API checks. These are automated and API checks, not a browser run.
- 2026-12-21, browser round 5 on the tested commit, production image (arm64), Chrome with Turkish locale, by a team member; checked against the server log and database (`docs/RELEASE.md` § 1):
  - ✅ Steps 1–3, 5–9 and 22 (Start run disabled at 0 steps; requirement added with "Manage Requirements"; sprint completed after the confirmation). Step 4 (criteria) not recorded.
  - ✅ Steps 10–16 and 19–21 on a second sprint ("Sprint 2"): run with step 1 Failed ("error 500 on pay") → run Failed, read-only; board Failed, 0 % verified, At risk; second run all passed → board Verified.
  - ⚠️ § Live updates: not clearly observed this round (board windows opened or refreshed between steps); the server log shows the board polled about every 5 s. Observed in round 1 on the same polling code. Rehearse it once before the demo without reloading browser B.
  - ✅ D-6: "rip-req", "RIP-REQ", "ışık" and "IŞIK" find "IŞIK AYARI" (RIP-REQ-001) in "Manage Requirements".
  - ⚠️ A private tab opened before the container was replaced showed "Failed to fetch dynamically imported module" on Epics (old bundle); a hard reload fixed it. Reload open tabs after a redeploy.
  - **Not re-checked:** archive / restore and unlink confirmations, dashboard and Traceability Matrix details (rounds 1–3).
