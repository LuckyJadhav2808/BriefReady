# BriefReady — Functional Audit & Test Results

> **Environment Limitation:** `node_modules/`, `.env`, `.next/`, a running PostgreSQL server (`127.0.0.1:5432` returned `TcpTestSucceeded: False`), and a deployed URL are not present. Therefore, **live runtime execution, automated test runs, and browser tests are `NOT VERIFIED`**. All findings below are established by direct static inspection of the source code.

---

## A. Landing Page (`src/app/page.tsx`, `src/components/landing/*`)
- **Status:** **BROKEN**
- **What exists:** `SiteNav`, `Hero`, 5 narrative chapters (`ChapterAmbiguity`, `ChapterEvidence`, `ChapterDependencies`, `ChapterScope`, `ChapterResult`), `Benefits`, `Innovations`, `Preview`, `HowItWorks`, `FinalCta`, `Footer`.
- **Issues found:**
  1. **Broken images (404):** `src/components/landing/hero.tsx:123` (`images/dossier.jpg`) and `src/components/landing/sections.tsx:127,142,157` (`images/annotations.jpg`, `images/drafting.jpg`, `images/ink-field.jpg`) reference files in `public/images/`, which does not exist in the repository.
  2. **Broken/dead animations:** `src/components/landing/chapters.tsx:121` defines `highlight = useSpring(scrollYProgress, ...)` and never uses it. `chapters.tsx:248-249,331` defines `progress = useMotionValue(0)` and `width = useSpring(progress, ...)` and binds `style={{ width }}` without ever updating `progress`, leaving the linking rule at `0px` width.
  3. **Mobile nav accessibility:** `SiteNav` mobile toggle (`sections.tsx:73-81`) lacks `aria-expanded` and Escape-key close.

## B. Authentication (`src/app/(auth)/*`, `src/app/api/auth/*`, `src/lib/auth.ts`)
- **Status:** **PARTIALLY WORKING** (unverified at runtime)
- **What exists:** Email/password signup, signin, signout, `br_session` HttpOnly cookie (30-day expiry, salted `scrypt`), `forgot` and `reset` flows, `/app` server layout guard (`src/app/app/layout.tsx:16-17`).
- **Issues found:**
  1. **Open redirect:** `src/app/(auth)/signin/page.tsx:13,26` reads `params.get("next") || "/app"` and calls `router.push(next)` without validating that `next` is a relative path.
  2. **Reset does not revoke sessions:** `src/app/api/auth/reset/route.ts` updates `passwordHash` without deleting existing rows in `sessions` for that user.
  3. **Plaintext reset link in logs:** `src/app/api/auth/forgot/route.ts:25` logs the secret reset URL to `console.info`.
  4. **Signup response mismatch:** `src/app/api/auth/signup/route.ts:43` returns `body.name` instead of the fallback `email.split("@")[0]` stored in DB.

## C. Project Management (`src/app/app/page.tsx`, `src/app/app/projects/**`, `src/app/api/projects/**`)
- **Status:** **PARTIALLY WORKING**
- **Issues found:**
  1. **No Edit or Delete UI:** `PATCH /api/projects/[id]` and `DELETE /api/projects/[id]` exist, and `src/app/legal/privacy/page.tsx:92` claims users can delete projects from project settings, but no UI exists anywhere to edit project details or delete a project.
  2. **Overview stats capped at 6 projects:** `src/app/app/page.tsx:30,72` limits `projects` query to `.limit(6)` and computes all dashboard counts only from those 6 IDs.
  3. **Invalid UUID crashes layout:** `src/app/app/projects/[id]/layout.tsx:32-41` passes raw `id` into `eq(projects.id, id)` without UUID validation, causing a PostgreSQL 500 error on non-UUID URLs.
  4. **Nav active state collision:** `src/components/nav.tsx:33` marks both `/app/projects` and `/app/projects/new` (and both `Dossier` and sub-tabs) active simultaneously due to `pathname.startsWith(item.href)`.

## D. AI Requirement Analysis (`src/lib/ai/extract.ts`, `src/app/api/projects/[id]/analyze/route.ts`)
- **Status:** **PARTIALLY WORKING**
- **Issues found:**
  1. **LLM prompt omits `budget` category:** `src/lib/ai/extract.ts:643` omits `budget` from the category list in `llmPrompt()`, even though `Category` enum (line 24) includes it.
  2. **Empty array insert crash:** `analyze/route.ts:115,139` calls `db.insert(...).values([])` without checking `.length > 0` if `toInsert` or `output.questions` (filtered by `requirementIndex != null`) is empty.
  3. **No DB transaction:** `analyze/route.ts` deletes unreviewed requirements and open questions before inserting new ones without a transaction.
  4. **Updates wrong brief version:** `analyze/route.ts:190-195` orders `projectBriefs` ascending by `version` instead of `desc(projectBriefs.version)`.

## E. Evidence Ledger (`src/app/app/projects/[id]/evidence/page.tsx`)
- **Status:** **PARTIALLY WORKING**
- **Issues found:**
  1. Only renders and highlights `sources[0]` (ignores additional messages in `sources[1..]`).
  2. Overlapping spans are silently skipped (`if (s.start < cursor) continue`).
  3. Selecting a span or requirement highlights it, but does not scroll the opposite pane into view.
  4. `CreateForm` calls `onDone()` even when `!res.evidenceVerified`, immediately overwriting the error toast with `"Requirement added."`.
  5. `RequirementRow` local `useState(r.title)` / `useState(r.description)` does not reset on Cancel or prop update.

## F. Decision Impact Graph (`src/app/app/projects/[id]/graph/page.tsx`, `src/lib/graph.ts`)
- **Status:** **PARTIALLY WORKING**
- **What works in code:** Deterministic prerequisite + shared-term edge builder (`buildGraph`), SVG canvas with pan, wheel zoom, fit-to-view, reset zoom, node selection, upstream/downstream highlighting, and empty state.
- **Issues found:**
  1. `"View requirement"` link (`graph/page.tsx:361`) navigates to `/evidence` without passing `?req=...` to select/scroll to the requirement.
  2. Unused `useProject(id)` call triggers a redundant `/api/projects/[id]` fetch on every graph page load.

## G. Clarification Questions (`src/app/app/projects/[id]/questions/page.tsx`)
- **Status:** **PARTIALLY WORKING**
- **Issues found:**
  1. No Delete button in UI even though `DELETE /api/projects/[id]/questions/[qid]` exists.
  2. Clicking `"Answered"` button (`questions/page.tsx:392`) does not set `answeredOrigin: "user"`.
  3. Inline edit form uses uncontrolled `defaultValue` and `document.getElementById()`.

## H. Project Brief Workspace (`src/app/app/projects/[id]/brief/page.tsx`, `src/app/api/projects/[id]/brief/route.ts`)
- **Status:** **BROKEN**
- **Issues found:**
  1. **User edits wiped on Regenerate:** Editing a `"client"` or `"ai"` entry (`brief/page.tsx:348`) does NOT change `source` to `"user"`, despite the UI claiming it does (line 471). `analyze/route.ts:225` only preserves `source === "user"`, so user edits are lost on regeneration.
  2. **Autosave 400 error on `+ Add entry`:** Clicking `+ Add entry` creates `text: ""` and triggers `touch()` -> 1600ms autosave, which fails `entrySchema` (`z.string().min(1)`) in `brief/route.ts:9`.
  3. **Title edit doesn't autosave:** Changing the brief `title` (`brief/page.tsx:230-231`) sets `saveState` to `"dirty"` without calling `touch()`.
  4. **`.print-only` visible on screen:** `globals.css` defines `.print-only { display: block !important; }` inside `@media print`, but never hides `.print-only` outside print media.
  5. **No brief version history:** `PUT /api/projects/[id]/brief` overwrites the existing row in-place; `version` is never incremented.

## I. Deliverables (`src/app/app/projects/[id]/deliverables/page.tsx`)
- **Status:** **PARTIALLY WORKING**
- **Issues found:** `requirementId` is not verified to belong to `projectId` in `POST` or `PATCH`. Empty criterion text falls back to `"Untitled criterion"` on save, while 1–2 char text fails `min(3)` validation.

## J. Approved Baseline (`src/app/app/projects/[id]/baseline/page.tsx`, `src/app/api/projects/[id]/baseline/route.ts`)
- **Status:** **PARTIALLY WORKING**
- **Issues found:**
  1. Historical baselines in the version history list (`baseline/page.tsx:182-206`) are not clickable/inspectable—only version number, title, note, and timestamp are shown.
  2. Approval modal state (`note`, `ack`) is not reset after approval.

## K. ScopeGuard (`src/app/app/projects/[id]/scopeguard/page.tsx`, `src/app/api/projects/[id]/scopeguard/**`, `src/lib/ai/scope.ts`)
- **Status:** **BROKEN**
- **Issues found:**
  1. **LLM path always fails Zod:** `scope.ts:235` asks for `{"items":[...]}`, `scope.ts:237` parses with `z.array(ScopeItemDraft)` instead of `z.object({ items: z.array(ScopeItemDraft) })`.
  2. **Compares against live requirements, not immutable snapshot:** `scopeguard/route.ts:101-103` queries `requirements` table by `reqIds` instead of using `snapshot.requirements`. Post-approval edits/deletions silently alter ScopeGuard's baseline comparison!
  3. **409 error contract mismatch:** `scopeguard/route.ts:80-87,135-142` returns `{ needsBaseline: true, message: "..." }`, while `src/lib/client.ts:33` reads `data.error`, causing `ClientApiError.message` to fall back to generic `"The request could not be completed."`.
  4. **Broken Promote workflow:** `scopeguard/[iid]/route.ts:102-115` inserts hardcoded `"[ScopeGuard v?] ..."`, sets `source: "ai"`, mutates `projectBriefs` in-place instead of creating a new revision, and the UI allows clicking `Promote to brief revision` repeatedly.
