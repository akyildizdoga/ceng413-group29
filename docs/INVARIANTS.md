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
