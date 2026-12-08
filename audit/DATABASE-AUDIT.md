# BriefReady — Database Schema & Data Integrity Audit

**Schema File:** `src/db/schema.ts`  
**Config:** `drizzle.config.json` (`dialect: "postgresql"`)  
**Connection:** `src/db/index.ts` (`drizzle-orm/node-postgres` + `pg.Pool`)

---

## 1. Verified Schema Inventory (17 Tables)

1. `users` (`id` uuid PK, `email` unique, `name`, `password_hash`, `created_at`)
2. `sessions` (`id` text PK, `user_id` FK -> `users.id` cascade, `expires_at`, `created_at`)
3. `password_resets` (`id` text PK, `user_id` FK -> `users.id` cascade, `expires_at`, `used_at`, `created_at`)
4. `projects` (`id` uuid PK, `user_id` FK -> `users.id` cascade, `name`, `client`, `status`, `position`, `created_at`, `updated_at`)
5. `source_requests` (`id` uuid PK, `project_id` FK -> `projects.id` cascade, `content`, `label`, `created_at`)
6. `analysis_runs` (`id` uuid PK, `project_id` FK -> `projects.id` cascade, `source_id` FK -> `source_requests.id` set null, `provider`, `model`, `status`, `duration_ms`, `counts` jsonb, `created_at`)
7. `requirements` (`id` uuid PK, `project_id` FK -> `projects.id` cascade, `source_id` FK -> `source_requests.id` set null, `title`, `description`, `classification`, `category`, `source_span`, `source_start`, `source_end`, `origin`, `review_state`, `priority`, `position`, `created_at`, `updated_at`)
8. `decision_nodes` (`id` uuid PK, `project_id` FK -> `projects.id` cascade, `requirement_id` FK -> `requirements.id` set null, `label`, `detail`, `kind`, `priority`, `origin`, `col`, `row`, `created_at`)
9. `decision_edges` (`id` uuid PK, `project_id` FK -> `projects.id` cascade, `from_id` FK -> `decision_nodes.id` cascade, `to_id` FK -> `decision_nodes.id` cascade, `rationale`, `origin`)
10. `clarification_questions` (`id` uuid PK, `project_id` FK -> `projects.id` cascade, `requirement_id` FK -> `requirements.id` set null, `question`, `explanation`, `context`, `priority`, `status`, `answer`, `answer_origin` [JS prop `answeredOrigin`], `position`, `created_at`, `updated_at`)
11. `project_briefs` (`id` uuid PK, `project_id` FK -> `projects.id` cascade, `version`, `title`, `sections` jsonb, `saved_at`, `created_at`)
12. `deliverables` (`id` uuid PK, `project_id` FK -> `projects.id` cascade, `requirement_id` FK -> `requirements.id` set null, `title`, `description`, `priority`, `status`, `notes`, `position`, `created_at`, `updated_at`)
13. `acceptance_criteria` (`id` uuid PK, `deliverable_id` FK -> `deliverables.id` cascade, `text`, `origin`, `done`, `position`, `created_at`)
14. `baseline_versions` (`id` uuid PK, `project_id` FK -> `projects.id` cascade, `version`, `title`, `snapshot` jsonb, `note`, `approved_by` FK -> `users.id` set null, `approved_at`)
15. `scope_requests` (`id` uuid PK, `project_id` FK -> `projects.id` cascade, `baseline_id` FK -> `baseline_versions.id` set null, `content`, `status`, `provider`, `created_at`)
16. `scope_items` (`id` uuid PK, `request_id` FK -> `scope_requests.id` cascade, `project_id` FK -> `projects.id` cascade, `classification`, `requirement_id` FK -> `requirements.id` set null, `deliverable_id` FK -> `deliverables.id` set null, `original_text`, `new_text`, `explanation`, `impact`, `evidence`, `confidence`, `state`, `position`, `created_at`)
17. `activity_logs` (`id` uuid PK, `project_id` FK -> `projects.id` cascade, `user_id` FK -> `users.id` set null, `action`, `detail` jsonb, `created_at`)

---

## 2. Schema, Integrity & Indexing Findings

1. **No Migration History:** There is no `drizzle/` migrations directory; the project relies on `drizzle-kit push`, which is unsafe for production schema evolution and rollback.
2. **No Row Level Security (RLS):** Confirmed in code and `README.md`—all tenant isolation is application-layer via `projects.userId`.
3. **Cross-Project Foreign Key Risk (IDOR-lite):** `clarification_questions.requirement_id`, `deliverables.requirement_id`, `decision_nodes.requirement_id`, and `scope_items.requirement_id` reference `requirements(id)` without a composite `(project_id, requirement_id)` foreign key or application-level ownership check on `POST`/`PATCH` of questions and deliverables.
4. **Missing Indexes:**
   - `password_resets.user_id` has no index.
   - `sessions.expires_at` has no index (expired sessions are never cleaned up).
   - `acceptance_criteria` has `ac_deliverable_idx`, good, but `scope_items.request_id` has no index (only `scopeitem_project_idx`).
   - `users.email` has `.unique()` AND a redundant `index("users_email_idx").on(t.email)`.
5. **Immutability Enforcement:** `source_requests` and `baseline_versions` immutability is enforced only by omitting `UPDATE` handlers in application code, not by database triggers/permissions.
6. **Live DB State:** **NOT VERIFIED** (PostgreSQL not running at `127.0.0.1:5432`).
