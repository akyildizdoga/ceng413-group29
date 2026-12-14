# Decisions

Short entries; supersede instead of stacking.

## Open questions

- **HTTP → HTTPS redirect (pending, found 2026-12-14):** the public URL answers plain `http://` with 200 instead of redirecting to HTTPS. The redirect belongs at the platform edge (Cloudflare / VibeHub ingress), so the question for the instructor / platform team is whether it can be enabled for our domain. Until answered: no application-level redirect (it would need `trust proxy` and an exception for the probes). The app already sends HSTS and `upgrade-insecure-requests`, which protect browsers after their first HTTPS visit. Revisit before adding login (passwords or session cookies must never travel over plain HTTP).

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
