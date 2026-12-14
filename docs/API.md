# API index

Request/response shapes are the Zod schemas in `shared/src/`. Errors: `{ "error": { "code", "message", "details"? } }`. Any unknown `/api` path or method returns `404` with code `NOT_FOUND`.

| Method | Path           | Purpose                                                  | Contract              |
| ------ | -------------- | -------------------------------------------------------- | --------------------- |
| GET    | `/healthz`     | Liveness probe                                           | `{ status: "ok" }`    |
| GET    | `/readyz`      | Readiness probe (503 when starting, stopping or DB down) | `{ status, reason? }` |
| GET    | `/api/v1/meta` | App name, version, database up/down                      | `appInfoSchema`       |
