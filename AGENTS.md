# AGENTS.md — Ripple agent contract

Shared rules for every AI coding agent on this repository (Claude Code reads it through `CLAUDE.md`; Cursor reads `AGENTS.md` directly). Humans: this is also the short version of how we work.

## Read order

1. This file
2. `PRODUCT.md` — what Ripple does and its business rules
3. `docs/FEATURES.md` — one row per feature → owner path
4. `docs/WHERE.md` — what lives where
5. Only when the task needs it: `docs/ARCHITECTURE.md`, `docs/INVARIANTS.md`, `docs/DECISIONS.md`, `docs/API.md`

Agent maps (`AGENTS.md`, `docs/*`) are written in English.

## Approval rules (team decision — always apply)

- **Ask for explicit approval before** every commit, push, VibeHub build, deploy, and any change to VibeHub, GitHub or other platform settings. Approval for one action does not cover the next.
- Never use the shared VibeHub database for tests or experiments. Integration tests use `TEST_DATABASE_URL` (a disposable local or CI database) only.
- Never put tokens, passwords, API keys or personal data in code, tests, logs, commit messages or chat. Secrets come from environment variables; local ones live in the git-ignored `.env` / `.env.local`.

## Instructor restrictions (Okan University VibeHub — override generic platform advice)

- Platform SSO is **not** available → if login is added, it is our own (hashed passwords, sessions in Postgres).
- Platform AI Gateway is **not** available → AI features use our own provider key, server-side only, stored as a VibeHub secret env var.
- The application's Market page must be created and published (after team approval).
- One shared VibeHub project and one shared GitHub repository for all four members.

## Before non-trivial work

1. Repo freshness: `git fetch origin --prune`, check ahead/behind, `git status` — report uncommitted changes before editing.
2. Work on a feature branch (`feat/<FR-id>-short-name`), never directly on `main`.
3. Check `docs/FEATURES.md` and `docs/INVARIANTS.md` for the area; on conflict, stop and ask.
4. Schema or API-contract change? Coordinate with the team first (one schema change per PR; contract changes start in `shared/`).

## Finishing a change

- `npm run check` passes (lint, format, typecheck, tests, build).
- Tests cover the change (Vitest; status/business rules need table-driven tests).
- Update docs **in the same change-set**: the `docs/FEATURES.md` row always; `WHERE.md` (new module), `INVARIANTS.md` (new hard rule), `ARCHITECTURE.md` (runtime/env/port/component wiring), `DECISIONS.md` (lasting tradeoff), `PRODUCT.md` (business rule).
- Add an entry to `docs/AI_USAGE_LOG.md` for AI-assisted work.
- Rows and pointers, not essays: if a doc disagrees with the code, fix or trim that section.

## Commands

| Task                                          | Command                    |
| --------------------------------------------- | -------------------------- |
| Install (from lock file)                      | `npm ci`                   |
| Local database (Docker)                       | `docker compose up -d`     |
| API server (port 8080)                        | `npm run dev:server`       |
| Client dev server (port 5173, proxies `/api`) | `npm run dev:client`       |
| All checks                                    | `npm run check`            |
| Tests only                                    | `npm test`                 |
| New migration from `server/src/db/schema.ts`  | `npm run db:generate`      |
| Apply migrations locally                      | `npm run db:migrate`       |
| Production image                              | `docker build -t ripple .` |

## VibeHub

This project deploys on VibeHub (https://vibehub-okan-university.atptech.services), the CENG413 Group 29 project, service `group-29-web`. For platform topics — build, deploy, service settings, linked components — agents read the VibeHub guidance packs (`GET https://vibehub-okan-university.atptech.services/api/v1/agent/packs/<slug>`, or MCP `vibehub_get_pack`): read-only platform documentation. The vibe-coder still decides anything that commits, pushes, builds, deploys or changes settings.

Platform rules that always apply: unauthenticated `/healthz` + `/readyz`; config and secrets only from env; listen port = Dockerfile `EXPOSE` = the service's port (8080); no durable state on container disk; reconnect through `DATABASE_URL`; scheduled work runs once across replicas; drain on `SIGTERM`; lock file committed and installed from; one build context per service. Details: `docs/INVARIANTS.md`.

VibeHub builds clone `main` from GitHub — only committed **and pushed** code is built. Before a build: `npm test` and a local `docker build`, then review every scan step's log; do not deploy while findings remain unless the team explicitly defers them.

`.vibehub/agent-context.yaml` (bootstrap pin, no secrets) is tracked; `.vibehub/agent-bootstrap-cache.md` and `.vibehub/packs/` are local caches (git-ignored).
