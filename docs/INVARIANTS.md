# Invariants

Hard rules. Breaking one needs a team decision recorded in `DECISIONS.md`.

## Platform (VibeHub)

1. `GET /healthz` and `GET /readyz` return 200 when healthy, are unauthenticated, and are registered before any other middleware. `/healthz` never depends on the database.
2. Configuration and secrets come only from environment variables — never hard-coded in source or the Dockerfile.
3. Listen port = Dockerfile `EXPOSE` = service port = **8080** (`PORT` env, default 8080).
4. No durable state on container disk; data lives in PostgreSQL.
5. Database connections always go through `DATABASE_URL`; never cache a resolved IP; broken clients are replaced.
6. Scheduled/background work runs once across replicas (Postgres advisory lock or a single worker).
7. On `SIGTERM`: stop being ready, stop accepting connections, finish in-flight requests, close the pool, exit.
8. `package-lock.json` is committed; installs use `npm ci`.
9. One service, one build context (repo root).

## Instructor

10. No platform SSO, no platform AI Gateway. Own login if any; own AI key server-side only.
11. No tokens, passwords or personal data in the repository, logs or chat.

## Team

12. Commit, push, VibeHub build/deploy and platform-setting changes need explicit approval.
13. Tests never touch the shared VibeHub database (`TEST_DATABASE_URL` only).
14. Product rules marked [I] in `PRODUCT.md` are implemented exactly; [P] rules only after approval.

## Data (approved 2026-12-15, details in `DATA_MODEL.md`)

15. Statuses (run, test, requirement, sprint) are derived on read by `shared/src/status/derive.ts`, never stored or re-implemented elsewhere.
16. Rows that belong to a project reference their parents in the **same project** (composite foreign keys).
17. At most one Active sprint per project, and a requirement in at most one non-Completed sprint (partial unique indexes).
18. Records with execution history are archived, never deleted (`restrict` foreign keys).
19. A run copies the test's requirement links (`test_run_requirements`) and step text (`step_results`) when it starts; history reads those copies. A test whose current steps differ from its latest run's copy is Not Run.
20. A failed step needs an actual result (Zod and a database check).
21. One schema change per pull request; generated migrations are never edited by hand.
