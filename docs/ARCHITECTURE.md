# Architecture

## Runtime

One Node.js 24 process (Express 5) per instance serves:

- `GET /healthz`, `GET /readyz` — VibeHub probes, unauthenticated, registered before other middleware
- `/api/v1/*` — JSON API (Zod-validated, uniform error body `{ error: { code, message, details? } }`); any other `/api` path → JSON 404
- everything else — the Vite-built React app from `client/dist`, with SPA fallback to `index.html`

Feature modules are Express routers mounted under `/api/v1` by `app.ts`; each receives `AppDeps`, including one Drizzle `db` built on the process's pg pool (`db/client.ts`). Write transactions follow the locking protocol in `INVARIANTS.md` (22–25).

The client uses React Router for the shared route table and TanStack Query for API state. `AppLayout` owns the responsive shell, project navigation and `/api/v1/meta` footer. Dashboard, project, epic and requirement routes load on demand. Workspace search and metrics reuse project queries. Feature pages are added in their stream folders; A2 provides only the shared shell and cross-stream placeholders. Status screens use `useStatusQuery` (five-second polling while visible), while local mutations call `invalidateProject` for immediate refresh.

The header `ThemeToggle` applies Tailwind’s `.dark` class on the document root. The `ripple-theme` preference takes priority over the legacy `ripple.theme` value and the system default.

Startup: load config from env → create pg pool → listen on `PORT` (default 8080) → apply migrations (advisory lock, retried while the database starts) → mark ready. `/readyz` is 503 until then, and again from the moment `SIGTERM` arrives; shutdown drains requests, closes the pool and exits within `SHUTDOWN_TIMEOUT_MS`.

State: none on container disk. All data lives in PostgreSQL via `DATABASE_URL` (tables: `DATA_MODEL.md`). Live updates (FR-23): the client polls every 5 s (`STATUS_POLL_INTERVAL_MS`) and refetches after its own changes — no extra component, works with any number of replicas. SSE is optional.

## VibeHub snapshot (from `vibehub_get_context` / `vibehub_get_status`, updated 2026-12-19)

| Item          | Value                                                                                                                                                                                                      |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Project       | CENG413 Group 29                                                                                                                                                                                           |
| Service       | `group-29-web`, branch `main`, `Dockerfile` at repo root, build context `.`                                                                                                                                |
| Port          | 8080 (`EXPOSE 8080`), probes `/healthz` (liveness), `/readyz` (readiness), 1 s timeout                                                                                                                     |
| Replicas      | 1 desired (the app is written to run with more)                                                                                                                                                            |
| Components    | PostgreSQL 16.6, linked → `DATABASE_URL`                                                                                                                                                                   |
| Web           | Public at https://ripple-group29.okan-uni.atptech.services (Cloudflare in front); platform auth off; SSO and AI Gateway unavailable (instructor); HTTP→HTTPS redirect is an open question (`DECISIONS.md`) |
| Deploy status | Running: release `20261219.1`, build of `main` at `72d70ca`, 1/1 ready (previous: `20261214.1` at `150c1f4`)                                                                                               |

### Release `20261219.1` (deployed 2026-12-19)

| Item              | Value                                                                                                                                                                                                                                       |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Build             | `vibehub-build-60d5b94a-e3649d`, commit `72d70ca` (merge of PR #17)                                                                                                                                                                         |
| Image             | `group-29-web:20261219.72d70ca.e9242c`, digest `sha256:8bcf1b70…4d2c`                                                                                                                                                                       |
| Contents          | busybox CVE-2026-124747 fix; F-02 server scaffold and client shell; status service (D1); sprint API (A3); test run start (D2a-1); first data-model migration                                                                                |
| Build scans       | Gate passed. Secret scan, SAST, dependency scan and image scan: 0 findings at high / critical (dependency scan: one medium advisory in dev-only `esbuild`, not in the image)                                                                |
| Runtime checks    | Running image = approved image (same digest); 1/1 ready, 0 restarts; `/healthz` 200, `/readyz` 200, `/api/v1/meta` reports `database: up`; the public HTTPS URL serves the client shell                                                     |
| Migration         | Checked **indirectly**: the server became ready (it reports ready only after migrations finish) and read-only API calls on the sprint, run and test-case paths answered `404 not found`, not `500`. Tables were not counted in the database |
| Image sync / CVEs | Image sync warning resolved; VibeHub reports no high / critical findings for the running image                                                                                                                                              |
| Rollback          | Redeploy `20261214.1`: the migration only adds tables, which the previous release ignores                                                                                                                                                   |

## Environment variables

See `README.md` § Configuration. Secrets only via VibeHub secret env vars; never in the repo or image.

## Image

Multi-stage `Dockerfile`: `npm ci` from the lock file → build → `npm ci --omit=dev` → runtime on `node:24.24.0-alpine3.25` (pinned digest), non-root `node` user, npm/corepack/yarn removed, `CMD node server/dist/index.js`.
