# BriefReady — Requirements & Feature Completeness Matrix

> **Note on Verification:** Because `node_modules/`, `.env`, a live PostgreSQL instance, and a deployed server are absent in this environment, **runtime execution is `NOT VERIFIED` (`No`)** for all features. Statuses below reflect static end-to-end code inspection (UI + API + DB + logic wiring).

| Feature | UI | Backend | Database | Tested (Runtime) | Status | Notes / Gaps |
|---|---|---|---|---|---|---|
| **Landing Page** | Yes | N/A | N/A | No (Static only) | **BROKEN** | 4 broken `images/*.jpg` (`public/` missing); dead `useScroll`/`useMotionValue` hooks in `chapters.tsx`; no GSAP/pinned sections. |
| **Theme Switching** | Yes | N/A | N/A | No | **PARTIALLY WORKING** | Light/dark toggle + `localStorage` (`br-theme`) + inline script implemented (`theme-toggle.tsx`, `layout.tsx`), unverified in browser. |
| **Authentication (Signup/Signin/Signout)** | Yes | Yes | Yes | No | **PARTIALLY WORKING** | Salted `scrypt` + `sessions` table implemented; open redirect on `?next=` in `signin/page.tsx`; signup rate limit keyed by email, not IP. |
| **Password Reset (Forgot/Reset)** | Yes | Yes | Yes | No | **PARTIALLY WORKING** | No SMTP provider (logs link to `console.info` / `EMAIL_DEV_MODE`); `reset` does not invalidate active sessions or wrap token consumption in a transaction. |
| **Account Settings** | Yes | Yes | Yes | No | **PARTIALLY WORKING** | Display name update works via `PATCH /api/account`, but header name is stale without refresh; no password change or account deletion UI. |
| **Project Creation** | Yes | Yes | Yes | No | **PARTIALLY WORKING** | `POST /api/projects` + `source_requests` insert + `analyze` flow wired; unverified at runtime. |
| **Project List & Overview** | Yes | Yes | Yes | No | **PARTIALLY WORKING** | Overview stats (`src/app/app/page.tsx`) only aggregate the 6 most recent projects (`limit(6)`), giving wrong totals for >6 projects. |
| **Project Edit & Delete** | **No** | Yes | Yes | No | **NOT IMPLEMENTED** | `PATCH/DELETE /api/projects/[id]` exist, but no UI exists to rename, edit client, change status, or delete a project. |
| **AI Requirement Analysis** | Yes | Yes | Yes | No | **PARTIALLY WORKING** | Deterministic engine works; LLM prompt omits `"budget"` category; `analyze/route.ts` lacks DB transaction and crashes on empty `toInsert`/`questions` arrays. |
| **Evidence Ledger** | Yes | Yes | Yes | No | **PARTIALLY WORKING** | Split view + `locateSpan` verification implemented; only displays `sources[0]`; no scroll-to-span on click; `CreateForm` overwrites error toast with success toast. |
| **Decision Impact Graph** | Yes | Yes | Yes | No | **PARTIALLY WORKING** | Hand-built SVG DAG with pan/zoom/fit-to-view; `"View requirement"` link doesn't deep-link/select the requirement on Evidence page. |
| **Clarification Questions** | Yes | Yes | Yes | No | **PARTIALLY WORKING** | Create/edit/answer/dismiss/copy/client-message implemented; no Delete button in UI despite `DELETE` endpoint existing; uncontrolled DOM edit inputs. |
| **Project Brief Workspace** | Yes | Yes | Yes | No | **BROKEN** | Editing `client`/`ai` entry does not flip `source` to `"user"` (wiped on regenerate); `+ Add entry` triggers 400 on autosave with empty text; `.print-only` visible on screen. |
| **Deliverables & Criteria** | Yes | Yes | Yes | No | **PARTIALLY WORKING** | CRUD + criteria checklist + status/progress implemented; `requirementId` not ownership-checked on create/patch. |
| **Baseline Approval & History** | Yes | Yes | Yes | No | **PARTIALLY WORKING** | Immutable `baseline_versions` snapshots created; history items cannot be clicked/inspected; modal state (`note`, `ack`) not reset after approval. |
| **ScopeGuard** | Yes | Yes | Yes | No | **BROKEN** | LLM path always fails Zod validation (`{"items":[...]}` vs `z.array`); `POST` reads live `requirements` instead of `snapshot.requirements`; 409 error message dropped by `client.ts`; `Promote` writes `[ScopeGuard v?]` with `source: "ai"` and mutates brief in-place. |
| **Export (Markdown & PDF)** | Yes | N/A | N/A | No | **PARTIALLY WORKING** | `toMarkdown` + blob download implemented; PDF uses `window.print()` + `@media print`; `.print-only` footer visible on screen. |
| **Activity Trail / Audit Log** | Yes | Yes | Yes | No | **PARTIALLY WORKING** | Logged on most mutations; missing on initial brief `POST`/`PUT` insert branch. |
