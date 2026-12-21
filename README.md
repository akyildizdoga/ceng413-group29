# Ripple

## Requirements, Sprints and Tests Tracker

**CENG413 Term Project - Group 29**

Okan University | Fall 2026

## Overview

Ripple is a web application designed to manage requirements,
sprints, test cases, test execution, and traceability
within a single platform.

## Team

- Gülce Kösem
- İrem İdil
- Doğa Akyıldız
- Selin Alçınkaya

## Project Status

All 24 functional requirements are implemented and validated (A5: API checks, automated tests, browser rounds 1–4); the release is not deployed yet. Per-feature status: [docs/FEATURES.md](docs/FEATURES.md) · release readiness: [docs/RELEASE.md](docs/RELEASE.md) · demo scenario: [docs/DEMO.md](docs/DEMO.md).

## Team Contributions

From the git history and merged pull requests on `main` (streams: [docs/MODULES.md](docs/MODULES.md)).

| Team member     | Original stream                                                 | Additional responsibilities                                                                                                                                                                       | Merged PRs                                  |
| --------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Doğa Akyıldız   | A — sprints, shared schema and integration                      | Phase 0 foundation, data model, server scaffold, sprint screens (A3), VibeHub build, deploy and release                                                                                           | #1, #5, #6, #8, #12, #26                    |
| Gülce Kösem     | B — projects, epics, requirements, acceptance criteria          | Shared client shell (F-02b), workspace UI and theme, sprint board and project dashboard (A4), Traceability Matrix, acceptance criteria on test cases, sprint membership dialog, D-5 and D-6 fixes | #10, #23, #27, #29, #31, #33, #34, #36, #37 |
| İrem İdil       | C — test cases, steps, requirement links, copy                  | Dark mode toggle and surfaces, Stream C integration fixes (D-1 – D-4), QA support                                                                                                                 | #11, #25, #30, #35                          |
| Selin Alçınkaya | D — test execution, step results, derived statuses, run history | Final integration and QA (A5), busybox image fix                                                                                                                                                  | #9, #17, #18, #19, #21, #24, #28            |

## Tech stack

React 19 · TypeScript · Vite · Tailwind CSS · Node.js 24 · Express 5 · PostgreSQL 16 · Drizzle ORM · Zod · Vitest · Docker · GitHub Actions. Deployed as one service on VibeHub (port 8080).

## Repository layout

```
client/   React single-page app (Vite)
server/   Express API; also serves the built client
shared/   Zod API contracts and shared domain logic
docs/     Project maps, decisions, demo scenario, release report and the AI usage log
```

More detail: [docs/WHERE.md](docs/WHERE.md) and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Getting started

Requirements: Node.js 24 (see `.nvmrc`), npm, and Docker Desktop for the local database.

```bash
npm ci                              # install exactly what package-lock.json pins
cp -n .env.example .env             # local settings (macOS / Linux); -n never overwrites an existing .env
docker compose -p ripple up -d --wait   # local PostgreSQL on 127.0.0.1:5432
npm run dev:server                  # API on http://localhost:8080
npm run dev:client                  # UI on http://localhost:5173 (proxies /api to 8080)
```

On Windows PowerShell, create `.env` with (it never overwrites an existing one; never commit `.env`):

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

Always pass `-p ripple` to `docker compose`. Without it the project name comes from the folder name, so a clone in another folder starts a second, empty Postgres on the same port.

The image build stops on purpose if busybox is below the patched version for your architecture (CVE-2026-124747); since 2026-12-20 both amd64 and arm64 builds pass. If a native build stops there, build with `docker build --platform linux/amd64 -t ripple .` ([docs/DECISIONS.md](docs/DECISIONS.md), 2026-12-18).

Integration tests need `TEST_DATABASE_URL` (see `.env.example`); they create and drop their own databases on that server. If the `ripple_test` database is missing (it is created only with a new volume): `docker compose -p ripple exec postgres psql -U postgres -c "CREATE DATABASE ripple_test"`.

**`npm ci` fails with "lock file's esbuild@0.25.12 does not satisfy esbuild@0.28.2"?** Your npm is too old, not the lock file. Seen with Node 24.6.0 (npm 11.5.1); npm 11.21.3, which CI uses through the latest Node 24, installs the same lock file cleanly. Fix: update to the latest Node 24. Workaround without updating: `npx -y npm@11 ci`. Do not run `npm install` to "repair" the lock file.

## Scripts

| Command               | Purpose                                                                        |
| --------------------- | ------------------------------------------------------------------------------ |
| `npm run check`       | Lint, format check, typecheck, tests and build — run before every pull request |
| `npm test`            | Unit tests; database integration tests run when `TEST_DATABASE_URL` is set     |
| `npm run build`       | Build shared, server and client                                                |
| `npm start`           | Run the built server (serves the client too)                                   |
| `npm run db:generate` | Create a SQL migration from `server/src/db/schema/` (`-- --name <short_name>`) |
| `npm run db:migrate`  | Apply migrations to `DATABASE_URL` (the server also does this at startup)      |

## Configuration

All configuration comes from environment variables (see [.env.example](.env.example)):

| Variable              | Default      | Purpose                                                  |
| --------------------- | ------------ | -------------------------------------------------------- |
| `PORT`                | `8080`       | HTTP port                                                |
| `DATABASE_URL`        | — (required) | PostgreSQL connection; injected by VibeHub in production |
| `LOG_LEVEL`           | `info`       | Log verbosity                                            |
| `DB_POOL_MAX`         | `10`         | Database connections per instance                        |
| `SHUTDOWN_TIMEOUT_MS` | `25000`      | Grace period for draining requests on SIGTERM            |
| `TEST_DATABASE_URL`   | —            | Disposable database for integration tests only           |

## Health checks

- `GET /healthz` — liveness: the process is running.
- `GET /readyz` — readiness: startup finished and the database answers; `503` otherwise.

## Contributing

Feature branches and pull requests into `main`; CI must pass and one teammate reviews. See [AGENTS.md](AGENTS.md) for the working rules shared by people and AI tools, and the pull request checklist in `.github/`.

## AI use

AI assistance is recorded in [docs/AI_USAGE_LOG.md](docs/AI_USAGE_LOG.md).
