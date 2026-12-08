# BriefReady — Executive Summary

**Audit Date:** 2026-12-07  
**Audit Scope:** Full read-only codebase, architecture, API, database, AI/LLM, security, UI/UX, performance, and deployment audit of `d:\Chrome downloads\Code\Projects\Brief ready`.  
**Environment State:** Static codebase inspection was completed across all ~65 source files in `src/` and root configuration files. Runtime execution (`tsc`, `eslint`, `next build`, live server, live PostgreSQL, browser/Lighthouse, and production URL checks) is **NOT VERIFIED** because `node_modules/`, `.env`, `.next/`, a running PostgreSQL instance (`127.0.0.1:5432` unreachable), and a deployed production URL are not present in this environment.

---

## 1. Overall Assessment

BriefReady is a **well-structured, genuinely implemented Next.js 16 (App Router) + React 19 + TypeScript + Drizzle ORM + PostgreSQL** application with a clear editorial aesthetic and an unusually principled core architecture:
- It avoids fake AI-only stubs by shipping both an optional LLM path (Anthropic/OpenAI) and a deterministic rule-based fallback (`src/lib/ai/extract.ts`, `src/lib/ai/scope.ts`).
- It enforces character-for-character span verification (`locateSpan` / `verifySpan`) so extracted evidence cannot be fabricated against `source_requests.content`.
- It models provenance (`client`, `ai`, `user`), immutable `source_requests`, immutable `baseline_versions` snapshots, and an auditable `Decision Impact Graph` (`src/lib/graph.ts`).

However, **the application is not yet production-ready** due to several concrete functional bugs, missing user-facing controls, broken static image references, and an LLM parsing bug in ScopeGuard.

**Estimated Functional Completeness (based on static code audit):** ~75–80% implemented, with several critical/high defects in core workflows.

---

## 2. Major Strengths

1. **Coherent Full-Stack Architecture:** Clean separation between Drizzle schema (`src/db/schema.ts`), auth/session helpers (`src/lib/auth.ts`), API wrapper (`src/lib/api.ts`), AI pipelines (`src/lib/ai/*`), and App Router UI (`src/app/**`).
2. **Evidence-First Invariants:** `source_requests.content` is append-only; `locateSpan()` verifies exact substrings; `missing` requirements always store `sourceSpan = null`.
3. **Deterministic Fallback Engine:** Full analysis, question generation, deliverable seeding, brief structuring, and ScopeGuard comparison work without external AI keys.
4. **Thoughtful Design System:** Custom light/dark token system in `src/app/globals.css`, editorial typography (`Fraunces`, `Manrope`, `JetBrains Mono`), `prefers-reduced-motion` support, and `@media print` rules for PDF export.

---

## 3. Major Weaknesses & Critical Blockers

1. **Missing `public/images/*` Assets (P0/P1 Visual Blocker):** Five `<img>` tags across the landing page (`src/components/landing/hero.tsx`, `src/components/landing/sections.tsx`) and auth shell (`src/components/auth-shell.tsx`) reference `images/dossier.jpg`, `images/annotations.jpg`, `images/drafting.jpg`, and `images/ink-field.jpg`, but no `public/` directory exists in the repository. All 5 images will 404.
2. **ScopeGuard LLM Output Schema Mismatch (P1 Bug):** `src/lib/ai/scope.ts` instructs the LLM to `Return {"items":[...]}`, but parses the response with `z.array(ScopeItemDraft).safeParse(...)` (expecting a root array). On OpenAI JSON mode or any compliant LLM response, Zod validation will always fail and silently fall back to the deterministic engine.
3. **Brief Editor Data-Loss & Save Bugs (P1 Bug):**
   - `src/app/app/projects/[id]/brief/page.tsx` does **not** flip `entry.source` to `"user"` when editing a `"client"` or `"ai"` entry, contradicting its own UI notice and causing user edits to be wiped on brief regeneration (`src/app/api/projects/[id]/analyze/route.ts` only preserves `source === "user"`).
   - Clicking `+ Add entry` inserts `text: ""` and triggers a 1600ms autosave, which fails `PUT /api/projects/[id]/brief` (`z.string().min(1)`) with HTTP 400 if the user pauses before typing.
4. **Missing Project Edit / Delete UI (P1 Incomplete Feature):** `PATCH /api/projects/:id` and `DELETE /api/projects/:id` exist in the backend, and `src/app/legal/privacy/page.tsx` tells users they can delete projects from project settings, but no project settings/edit/delete UI exists anywhere in the frontend.
5. **Security Gaps (P1):**
   - Open redirect in `src/app/(auth)/signin/page.tsx` (`?next=https://evil.com`).
   - Password reset (`src/app/api/auth/reset/route.ts`) does not revoke active user sessions, and `src/app/api/auth/forgot/route.ts` logs plaintext reset links to `console.info`.
   - Non-UUID route parameters (`[id]`, `[rid]`, `[qid]`, `[did]`, `[iid]`) cause PostgreSQL `invalid input syntax for type uuid` 500 errors instead of 400/404.
6. **Runtime & Deployment Unverified:** No `node_modules`, no `.env`, no running database, and no deployed URL exist in this workspace.

---

## 4. Overall Verdict

**FUNCTIONALLY INCOMPLETE**

The core architecture and most UI/API surfaces are built, but broken static image assets, the ScopeGuard LLM schema mismatch, Brief editor data-preservation/autosave bugs, missing project edit/delete UI, and unverified runtime/deployment state prevent it from being ready for demonstration or production without fixes and live verification.
