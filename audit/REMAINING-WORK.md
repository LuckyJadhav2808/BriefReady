# BriefReady — Remaining Work Checklist

Before BriefReady can be considered **PRODUCTION READY**, complete the following:

## 1. Critical Fixes
- [ ] Add `public/images/` assets (`dossier.jpg`, `annotations.jpg`, `drafting.jpg`, `ink-field.jpg`) or replace with inline/SVG plates.
- [ ] Fix `BriefPage` entry editing to set `source = "user"` so edits survive regeneration.
- [ ] Fix `BriefPage` `+ Add entry` autosave failing with 400 on empty text.
- [ ] Fix `ScopeGuard` LLM Zod parser (`z.object({ items: ... })` instead of `z.array(...)`).
- [ ] Fix `ScopeGuard` to compare against `snapshot.requirements` rather than live DB rows.
- [ ] Fix `ScopeGuard` 409 response shape (`{ error, needsBaseline }`) and `Promote` revision logic.
- [ ] Fix open redirect on `/signin?next=...`.

## 2. Missing Product Functionality
- [ ] Build UI for editing project metadata (name, client, status) and deleting a project.
- [ ] Build UI for viewing/comparing historical `baseline_versions` snapshots.
- [ ] Add Delete action to Clarification Questions UI.
- [ ] Add account deletion / password change in `/app/settings` (or update privacy policy).
- [ ] Configure real SMTP/email provider for password resets (and remove plaintext link logging).

## 3. Data Integrity, Security & Reliability
- [ ] Add UUID validation on all `[id]` route params and server layouts.
- [ ] Wrap multi-step mutations (`analyze`, `baseline`, `deliverables`, `reset`) in `db.transaction()`.
- [ ] Revoke active `sessions` on password reset.
- [ ] Validate `requirementId` ownership in `questions` and `deliverables` APIs.
- [ ] Generate proper Drizzle SQL migrations (`drizzle-kit generate`) instead of relying solely on `push`.
- [ ] Add security headers in `next.config.ts` and IP-based rate limiting.

## 4. UI/UX & Motion Polish
- [ ] Fix `.print-only` visibility on screen in `globals.css`.
- [ ] Fix `NavList` active state prefix matching.
- [ ] Fix or remove dead scroll/motion hooks in `chapters.tsx` and implement intended scroll storytelling.
- [ ] Add cross-pane scroll sync in Evidence Ledger and deep-link from Decision Graph.

## 5. Verification & Deployment
- [ ] Install dependencies (`npm install`), configure `.env`, and provision PostgreSQL.
- [ ] Run `npm run typecheck`, `npm run lint`, and `npm run build` with zero errors.
- [ ] Add automated unit, integration, and Playwright E2E tests covering auth, evidence verification, brief editing, baseline approval, and ScopeGuard.
- [ ] Verify deployed production URL, Lighthouse/Core Web Vitals, and live AI provider integration.
