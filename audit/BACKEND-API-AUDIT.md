# BriefReady — Backend & API Audit

All route handlers are located under `src/app/api/` and wrapped with `route()` from `src/lib/api.ts`, which catches `ApiError` and unexpected errors (returning `500`).

---

## 1. Endpoint Inventory

| Method | Route | Auth | Validation (Zod) | Rate Limit | Key Issues |
|---|---|---|---|---|---|
| `GET` | `/api/health` | None | None | None | Executes `SELECT 1`; returns `{ ok: true }` or 500 `{ ok: false }`. |
| `POST` | `/api/auth/signup` | None | `email`, `name`, `password` (min 10) | `5 / 5m` per email | Rate limit keyed by email (not IP); returns `body.name` instead of fallback name; unused `verifyPassword` import. |
| `POST` | `/api/auth/signin` | None | `email`, `password` | `12 / 5m` per email | Rate limit keyed by email (not IP); constant-time scrypt check. |
| `POST` | `/api/auth/signout` | None | None | None | Deletes session from DB and clears `br_session` cookie. |
| `GET` | `/api/auth/me` | Optional | None | None | Redundant `users` query for `verified: projects.length > 0`. |
| `POST` | `/api/auth/forgot` | None | `email` | `5 / 5m` per email | Logs plaintext reset URL to `console.info`; comment says 202, returns 200; unused `ApiError` import. |
| `POST` | `/api/auth/reset` | None | `token`, `password` (min 10) | `10 / 5m` per token | Does not revoke active `sessions`; token consumed before password update without transaction. |
| `PATCH` | `/api/account` | `requireUser()` | `name` (1..120) | None | Works as expected. |
| `GET` | `/api/projects` | `requireUser()` | None | None | No pagination; loads all projects and aggregates counts in JS. |
| `POST` | `/api/projects` | `requireUser()` | `name`, `client`, `request` (min 40) | `20 / 1m` per user | No DB transaction between `projects` and `source_requests` insert. |
| `GET` | `/api/projects/[id]` | `requireUser()` | None | None | No UUID validation on `[id]` (returns 500 on malformed UUID); no pagination on `activity`/`scopeRequests`. |
| `PATCH` | `/api/projects/[id]` | `requireUser()` | `name`, `client`, `status` | None | No UUID validation on `[id]`; **no frontend UI calls this endpoint**. |
| `DELETE` | `/api/projects/[id]` | `requireUser()` | None | None | No UUID validation on `[id]`; **no frontend UI calls this endpoint**. |
| `POST` | `/api/projects/[id]/analyze` | `requireUser()` | `request?`, `label?` | `12 / 1m` per user | No DB transaction; crashes on empty `toInsert` or `questions` array; updates oldest brief (`orderBy(version)` asc); drops LLM questions with `requirementIndex: null`. |
| `GET` | `/api/projects/[id]/requirements` | `requireUser()` | None | None | No UUID validation. |
| `POST` | `/api/projects/[id]/requirements` | `requireUser()` | `title`, `description`, `classification`, `category` (unvalidated string), `sourceSpan`, `priority` | `60 / 1m` per user | Silently drops unverified `sourceSpan` instead of 400 (inconsistent with `PATCH`). |
| `PATCH` | `/api/projects/[id]/requirements/[rid]` | `requireUser()` | `patchSchema` | None | No UUID validation on `[id]`/`[rid]`. |
| `DELETE` | `/api/projects/[id]/requirements/[rid]` | `requireUser()` | None | None | No UUID validation. |
| `GET` | `/api/projects/[id]/questions` | `requireUser()` | None | None | No UUID validation. |
| `POST` | `/api/projects/[id]/questions` | `requireUser()` | `createSchema` | `60 / 1m` per user | `requirementId` is not verified to belong to `projectId` (cross-project link risk). |
| `PATCH` | `/api/projects/[id]/questions/[qid]` | `requireUser()` | `patchSchema` | None | `requirementId` not verified to belong to `projectId`. |
| `DELETE` | `/api/projects/[id]/questions/[qid]` | `requireUser()` | None | None | **No frontend UI calls this endpoint.** |
| `GET` | `/api/projects/[id]/brief` | `requireUser()` | None | None | Returns latest brief by `desc(version)`. |
| `PUT` | `/api/projects/[id]/brief` | `requireUser()` | `title`, `sections` (`entry.text` min 1) | None | Overwrites in-place instead of versioning; missing `activityLogs` on initial insert; rejects empty entries created by UI `+ Add entry`. |
| `GET` | `/api/projects/[id]/graph` | `requireUser()` | None | None | Computes `inDegree`/`outDegree` in JS. |
| `GET` | `/api/projects/[id]/deliverables` | `requireUser()` | None | None | No UUID validation. |
| `POST` | `/api/projects/[id]/deliverables` | `requireUser()` | `createSchema` | `60 / 1m` per user | `requirementId` not verified to belong to `projectId`. |
| `PATCH` | `/api/projects/[id]/deliverables/[did]` | `requireUser()` | `patchSchema` | None | `requirementId` not verified to belong to `projectId`; sequential `for` loop for criteria updates without transaction. |
| `DELETE` | `/api/projects/[id]/deliverables/[did]` | `requireUser()` | None | None | No UUID validation. |
| `GET` | `/api/projects/[id]/baseline` | `requireUser()` | None | None | Returns `latest`, `versions`, `readiness`, etc. |
| `POST` | `/api/projects/[id]/baseline` | `requireUser()` | `note`, `acknowledge: literal(true)` | `10 / 1m` per user | No DB transaction for version increment + insert + project status update. |
| `GET` | `/api/projects/[id]/scopeguard` | `requireUser()` | None | None | No UUID validation. |
| `POST` | `/api/projects/[id]/scopeguard` | `requireUser()` | `content` (min 20) | `15 / 1m` per user | Returns `{ needsBaseline, message }` on 409 (mismatch with `client.ts` expecting `{ error }`); queries live `requirements` instead of `snapshot.requirements`. |
| `PATCH` | `/api/projects/[id]/scopeguard/[iid]` | `requireUser()` | `state` | None | No UUID validation. |
| `POST` | `/api/projects/[id]/scopeguard/[iid]` | `requireUser()` | None | None | Hardcodes `[ScopeGuard v?]`, sets `source: "ai"`, mutates brief in-place instead of creating a revision, silently no-ops if target section was deleted. |

---

## 2. Cross-Cutting Backend Issues

1. **Missing UUID Validation on Route Params:** Every `[id]`, `[rid]`, `[qid]`, `[did]`, `[iid]` parameter is passed directly to PostgreSQL `uuid` columns. Malformed IDs trigger Postgres errors caught as `500` instead of `400`/`404`.
2. **In-Memory Rate Limiter (`src/lib/api.ts:79-91`):** Uses an unbounded `Map` (`buckets`) that never evicts expired keys (memory leak in long-running processes) and does not share state across multiple server/serverless instances.
3. **Missing Transactions:** Multi-step mutations (`analyze`, `baseline`, `deliverables PATCH`, `reset`, `POST /api/projects`) run sequential queries without `db.transaction()`.
4. **Inconsistent Error Payload on 409:** `src/lib/client.ts:33` expects `{ error: string }`, while `scopeguard/route.ts` 409 responses send `{ needsBaseline: true, message: "..." }`.
