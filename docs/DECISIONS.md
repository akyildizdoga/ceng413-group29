# Decisions

Short entries; supersede instead of stacking.

## Open questions

- **HTTP → HTTPS redirect (pending, found 2026-12-14):** the public URL answers plain `http://` with 200 instead of redirecting to HTTPS. The redirect belongs at the platform edge (Cloudflare / VibeHub ingress), so the question for the instructor / platform team is whether it can be enabled for our domain. Until answered: no application-level redirect (it would need `trust proxy` and an exception for the probes). The app already sends HSTS and `upgrade-insecure-requests`, which protect browsers after their first HTTPS visit. Revisit before adding login (passwords or session cookies must never travel over plain HTTP).

## 2026-12-18 — Stream C links and test-case copies

- New requirement ↔ test links are refused with `422 RULE_VIOLATION` if either record is archived. Cross-project links are refused. Existing links remain visible for archived records and can be explicitly removed in a writable project.
- Test-case copy keeps the existing `copyTestCaseSchema` and `includeLinks` field unchanged. `includeLinks: false` copies the test case and ordered steps only; `includeLinks: true` also copies current requirement links, but only for requirements that are not archived.
- Copy responses include `requirementIds` containing the links actually copied, so skipped archived requirements are visible. Execution history is never copied.
- Archived test cases cannot be copied (`422 RULE_VIOLATION`). Copies receive a new key, start unarchived, use `"<original title> (copy)"`, and truncate the title as necessary to the existing title limit.

## 2026-12-18 — Shared frontend shell (F-02b)

- **Routing:** React Router owns the exact route table in `client/src/app/routes.tsx`; stream folders own their page components.
- **Data:** TanStack Query is the only application query cache. Project queries start with `projectKey(projectId)`, and `invalidateProject` refreshes the project plus project-list queries.
- **Status refresh:** `useStatusQuery` polls every `STATUS_POLL_INTERVAL_MS` only while the tab is visible; local mutations invalidate immediately.
- **No mock business state:** A2 keeps only placeholders and shared components. The old `feat/stream-b-ripple-ui` branch remains a design reference; localStorage/hash-routing mock data is not carried into main.

## 2026-12-18 — busybox CVE-2026-124747 in the base image

- Trivy (CI, and VibeHub for the running image) found CVE-2026-124747 (HIGH) in `busybox`, `busybox-binsh` and `ssl_client` 1.38.0-r9 of the pinned `node:24.24.0-alpine3.25` base; fixed in 1.38.0-r12. The newest digest of that tag (Alpine 3.25.1, also `node:24-alpine`) still ships r9, so the runtime stage runs `apk upgrade --no-cache busybox busybox-binsh ssl_client` (r13 today) before switching to the non-root user. The digest pin is kept; the finding is fixed, not ignored. Rescan: 0 HIGH/CRITICAL, 0 secrets. Remove the line when a base digest ships busybox ≥ 1.38.0-r12. Side effect: the runtime image is no longer byte-for-byte reproducible from the digest alone (the upgrade takes the current Alpine package).
- **2026-12-19 update:** the official Alpine v3.25/main index has busybox 1.38.0-r13 for x86_64 but still 1.38.0-r9 for aarch64, so the upgrade fixed amd64 builds (CI) and silently did nothing on arm64 (Apple Silicon). Rechecked: no official `node:24` Alpine digest ships ≥ r12 (the newest `24.24.0-alpine3.25` digest and `24-alpine3.24` are still vulnerable). Decision: keep the digest pin and the upgrade, and make the runtime stage **fail the build** when any of the three packages is below 1.38.0-r12, so no architecture can produce a vulnerable image; the finding is not suppressed. Until the aarch64 index has the fix, build and scan locally with `--platform linux/amd64`. VibeHub's build architecture is to be confirmed by the release owner.
- **2026-12-20 update:** the Alpine v3.25/main aarch64 index now also has busybox 1.38.0-r13. No-cache builds for amd64 and arm64 both upgrade the three packages to r13 and pass the check; Trivy (HIGH/CRITICAL, ignore-unfixed) finds nothing on either image. The check still stops a build on an unpatched base (verified with the same loop on the pinned base without the upgrade). The digest pin, the upgrade and the check stay until a base digest ships busybox ≥ 1.38.0-r12.

## 2026-12-17 — Integration scaffold F-02 and locking protocol

- **Shared write helpers** in `server/src/db/helpers.ts` (`assertProjectWritable`, `nextKey`, `appendPosition`, `reorderChildren`, `deleteChildAndRenumber`) so the four streams lock and number rows the same way.
- **Locking protocol** (`INVARIANTS.md` 22–25): project row `FOR NO KEY UPDATE` first, then list parent, test case, sprint. Stream D proposed `FOR SHARE` on the project; rejected because a transaction that then updates the project's key counter (`nextKey`, epic positions) would deadlock with a second one doing the same. Cost of the chosen lock: writes within one project run one after another (each a few milliseconds). Stream D's lock order and Stream C's / D's row locks on test cases and sprints are kept.
- **Parent locks use `FOR NO KEY UPDATE`, not `FOR UPDATE`**: no one changes a parent's id, and `FOR UPDATE` would also block foreign-key inserts that reference the parent (e.g. a new run of that test case).
- **Postgres errors → API errors** in one place (`server/src/http/errors.ts`): 23505 / 23503 → 409, 23514 → 422, 22P02 → 400. Drizzle wraps driver errors (`DrizzleQueryError.cause`), so both levels are checked.
- **Home page:** the projects list replaces the Phase 0 landing page; version and database status from `/api/v1/meta` move to the app footer (client shell, F-02b).

## 2026-12-15 — Data model, contracts and work streams (approved by the team)

- **Schema:** 12 tables in `server/src/db/schema/` (one file per stream), first migration `0000_data_model`. Same-project composite foreign keys, check constraints and a partial unique index enforce the hard rules in the database.
- **Statuses derived, never stored**, by pure functions in `shared/src/status/`.
- **Historical traceability (Q6)** without versioning: runs copy requirement links and step text at start.
- **Simplified for the 8-day schedule:** no optimistic concurrency, no pagination, no test-case version (`steps_version`), no sprint completion snapshot. Consequences listed in `DATA_MODEL.md` § limitations; E14 changed, E7 dropped.
- **Step changes reset a test to Not Run (E6), without a version column:** the test's current steps are compared with its latest run's step snapshot. Added in review on 2026-12-15, because without it a passed test stayed Passed after a never-run step was added, contradicting the instructor rule "all steps pass → test passes".
- **E12 enforced by the database:** generated `sprints.is_completed`, copied into `sprint_requirements` by a cascading foreign key, plus a partial unique index. Chosen over a trigger or service-only check: declarative and race-free.
- **Live status:** polling every 5 s plus refetch after the user's own changes; SSE optional. Supersedes the SSE + LISTEN/NOTIFY plan.
- **Design decisions Q2–Q13** accepted as project rules [P] (`DATA_MODEL.md`). They are not instructor requirements.
- **Ownership and names:** streams A–D (`MODULES.md`). Team policy since 2026-12-22 (replaces the 2026-12-15 rule that kept names out of the repository): member names are allowed in `README.md` and `docs/AI_USAGE_LOG.md`; code and technical documentation use stream IDs. The instructor's briefing does not prohibit names.

## 2026-12-14 — Unknown API paths

- Every unmatched `/api` path (any version, any method) returns the JSON `NOT_FOUND` error, never the SPA page or Express's HTML 404. The message shows the path without the query string.

## 2026-12-12 — Phase 0 foundation (approved by the team)

- **Stack:** React + TypeScript + Vite + Tailwind CSS; Node.js 24 LTS + Express 5; PostgreSQL 16 (existing VibeHub component); Drizzle ORM; Zod; Vitest; Docker; GitHub Actions.
- **Repo shape:** npm workspaces `client`, `server`, `shared`, one root `package-lock.json`, one VibeHub service on port 8080 serving API and client.
- **TypeScript 6.0** (not 7.x): typescript-eslint supports TypeScript < 6.1.
- **Migrations:** Drizzle Kit generates SQL into `server/drizzle/`; the server applies them at startup under a Postgres advisory lock.
- **Deferred:** authentication, evidence attachments, AI features (optional scope, after the mandatory FRs); live updates (SSE / LISTEN-NOTIFY) until the live-board phase; final four-person task split until the foundation is merged.
- **FR definitions and edge-case rules** are proposed interpretations [P], not instructor requirements.
- **`.vibehub/`:** `agent-context.yaml` tracked; `agent-bootstrap-cache.md` and `packs/` git-ignored (local caches).
- **CI/CD:** GitHub Actions runs checks and security scans only; VibeHub build and deploy stay manual with explicit approval.
- **Local database:** Docker Compose Postgres with trust auth bound to 127.0.0.1 — no password stored in the repo.
- **CI scanner pins:** GitHub Actions pinned by commit SHA; Trivy action v0.36.0 (verified release, not affected by GHSA-9p44-j4g5-cfx5) runs Trivy scanner v0.77.0.
- **Accepted dev-only findings:** `npm audit` reports 4 moderate findings, all via `drizzle-kit` → `@esbuild-kit/*` → `esbuild` (its development server can be read by other websites). `drizzle-kit` is a devDependency used only to generate migrations; it never runs a dev server, is not in the production image, and production dependencies audit clean. Revisit when `drizzle-kit` ships a fixed release (Dependabot tracks it). The Phase 0 image scan (Trivy v0.77.0) found 0 vulnerabilities and 0 secrets.
  - 2026-12-21 re-confirmed by the release owner for the final release: still dev-only (`esbuild@0.18.20` via `drizzle-kit` → `@esbuild-kit/*`), not in the production image, no esbuild dev server used anywhere; the Dependabot alert stays open (not dismissed). Revisit after the release (`drizzle-kit` 1.0 stable or an `overrides` entry, tested with the full check).
