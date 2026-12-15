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

In development — **Phase 0 (foundation)**: application skeleton, landing page, health checks, database connectivity, migrations, Docker image and CI. Feature work (FR-01 – FR-24) starts in Phase 1.

## Tech stack

React 19 · TypeScript · Vite · Tailwind CSS · Node.js 24 · Express 5 · PostgreSQL 16 · Drizzle ORM · Zod · Vitest · Docker · GitHub Actions. Deployed as one service on VibeHub (port 8080).

## Repository layout

```
client/   React single-page app (Vite)
server/   Express API; also serves the built client
shared/   Zod API contracts and shared domain logic
docs/     Project maps, decisions and the AI usage log
```

More detail: [docs/WHERE.md](docs/WHERE.md) and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Getting started

Requirements: Node.js 24 (see `.nvmrc`), npm, and Docker Desktop for the local database.

```bash
npm ci                    # install exactly what package-lock.json pins
cp .env.example .env      # local settings (never commit .env)
docker compose up -d      # local PostgreSQL on 127.0.0.1:5432
npm run dev:server        # API on http://localhost:8080
npm run dev:client        # UI on http://localhost:5173 (proxies /api to 8080)
```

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
