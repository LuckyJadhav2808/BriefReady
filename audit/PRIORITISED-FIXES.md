# BriefReady — Prioritised Fix List

## P0 — Critical (Data Loss, Security, Broken Core Assets)

1. **Restore or replace missing `public/images/*` assets** (`images/dossier.jpg`, `annotations.jpg`, `drafting.jpg`, `ink-field.jpg`) referenced in `hero.tsx`, `sections.tsx`, and `auth-shell.tsx` (use leading `/images/...` paths).
2. **Fix Brief Editor data loss on regeneration** (`src/app/app/projects/[id]/brief/page.tsx:348`): Flip `source` to `"user"` when editing a `"client"` or `"ai"` entry, matching the UI's documented guarantee and `analyze/route.ts:225`.
3. **Fix ScopeGuard LLM Zod schema mismatch** (`src/lib/ai/scope.ts:237`): Parse `z.object({ items: z.array(ScopeItemDraft) })` instead of `z.array(ScopeItemDraft)`.
4. **Fix Open Redirect on Sign-In** (`src/app/(auth)/signin/page.tsx:13`): Validate that `next` starts with `/` and not `//`.

## P1 — High (Core Workflows Broken / Incomplete / Security)

5. **Fix ScopeGuard baseline comparison source** (`src/app/api/projects/[id]/scopeguard/route.ts:101`): Compare against `snapshot.requirements` from the immutable baseline snapshot, not live `requirements` rows.
6. **Fix ScopeGuard 409 error contract** (`scopeguard/route.ts` vs `src/lib/client.ts:33`): Return `{ error: message, needsBaseline: true }` so `ClientApiError` displays the real explanation.
7. **Fix ScopeGuard Promote revision flow** (`src/app/api/projects/[id]/scopeguard/[iid]/route.ts`): Remove hardcoded `[ScopeGuard v?]`, set `source: "user"` (or `"client"`), create/mark a proper revision, and prevent duplicate promotions in UI.
8. **Fix Brief `+ Add entry` 400 autosave failure** (`brief/page.tsx:423`): Do not autosave empty-text entries, or initialize/guard before `PUT /api/projects/[id]/brief`.
9. **Add Project Edit & Delete UI** for existing `PATCH/DELETE /api/projects/[id]` endpoints (and fulfill `legal/privacy` claim).
10. **Wrap multi-step DB writes in `db.transaction()`** (`analyze/route.ts`, `baseline/route.ts`, `deliverables/[did]/route.ts`, `auth/reset/route.ts`) and guard empty array inserts in `analyze/route.ts:115,139`.
11. **Fix `analyze/route.ts:190` brief query order**: Use `desc(projectBriefs.version)` instead of ascending.
12. **Revoke active sessions on password reset** (`src/app/api/auth/reset/route.ts`) and stop logging plaintext reset links (`src/app/api/auth/forgot/route.ts:25`).
13. **Validate UUID route parameters** (`[id]`, `[rid]`, `[qid]`, `[did]`, `[iid]`) in API routes and `projects/[id]/layout.tsx` to return 400/404 instead of 500.

## P2 — Medium (Incomplete Features, Edge Cases, UX, Performance)

14. **Fix Overview stats cap** (`src/app/app/page.tsx:30`): Aggregate counts across all user projects, not just the 6 most recent.
15. **Fix active nav highlighting** (`src/components/nav.tsx:33`): Prevent `/app/projects` from matching `/app/projects/new`, and `01 Dossier` from matching all sub-tabs.
16. **Fix broken landing page animations** (`src/components/landing/chapters.tsx`): Wire `highlight` and `progress`/`width` or remove dead hooks; fix `ChapterAmbiguity` initial highlight style.
17. **Hide `.print-only` on screen** (`src/app/globals.css:221`).
18. **Add cross-pane scroll & deep-linking**: Scroll source/requirement into view in `evidence/page.tsx`; deep-link `"View requirement"` from `graph/page.tsx`; remove unused `useProject(id)` in `graph/page.tsx`.
19. **Fix `CreateForm` toast overwrite** (`evidence/page.tsx:524-527`).
20. **Add Delete button in Questions UI** (`questions/page.tsx`) and set `answeredOrigin: "user"` on `"Answered"`.
21. **Make historical baselines inspectable** in `baseline/page.tsx` and reset modal state after approval.
22. **Verify `requirementId` belongs to `projectId`** in `questions` and `deliverables` `POST`/`PATCH`.
23. **Add `"budget"` to `llmPrompt()`** in `src/lib/ai/extract.ts:643`.
24. **Replace email-only in-memory rate limiter** with IP + user/email keying and TTL eviction (or Redis/Upstash for multi-instance).

## P3 — Low (Polish, Cleanup, Maintainability)

25. Remove unused imports/variables (`verifyPassword` in `signup/route.ts`, `ApiError` in `forgot/route.ts`, `emptySections`/`inArray`/`or` in `analyze/route.ts`, `scopeRequests` in `scopeguard/[iid]/route.ts`, `delById` in `scopeguard/route.ts`, `extra` in `deliverables/page.tsx`, `cart` duplicate in `extract.ts`).
26. Update `SettingsPage` to refresh user name in header after `PATCH /api/account`.
27. Add `aria-expanded` to mobile nav button (`sections.tsx`) and Escape-key close to modals.
28. Add security headers in `next.config.ts`.
29. Fix `signup/route.ts:43` returned `name` and `brief/route.ts:62` missing `activityLogs` on initial insert.
