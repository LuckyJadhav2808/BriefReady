# BriefReady — Performance Audit

> **Measurement Status:** **NOT VERIFIED.** Because `node_modules/`, `.next/`, and a running server are not present in this environment, **Lighthouse scores, LCP, CLS, INP, bundle sizes, and live API/DB latencies could not be measured** and are not fabricated.

---

## 1. Static Performance Findings

1. **Missing Pagination on List & Project Endpoints:**
   - `GET /api/projects` loads all user projects, all requirements, all questions, and all deliverables into memory to compute counts (`src/app/api/projects/route.ts:43-72`).
   - `GET /api/projects/[id]` loads 9 tables in `Promise.all` plus 2 follow-up queries (`acceptanceCriteria`, `scopeItems`), including full `snapshot` JSONB blobs for every `baseline_versions` row (`src/app/api/projects/[id]/route.ts:60-63`), even on tabs that only need a subset (e.g. `brief`, `deliverables`, `questions`).
2. **Redundant Fetches on Graph Page (`src/app/app/projects/[id]/graph/page.tsx:24-25`):**
   - Calls both `useGraph(id)` and `useProject(id)`, even though `project` is never used—doubling the initial API payload.
3. **Sequential DB Loops:**
   - `POST /api/projects/[id]/analyze` (`analyze/route.ts:160-186,249-255`) inserts deliverables and decision nodes one-by-one in `for` loops instead of batching.
   - `PATCH /api/projects/[id]/deliverables/[did]` (`deliverables/[did]/route.ts:79-95`) updates/inserts acceptance criteria one-by-one in a `for` loop.
4. **Full-Page `reload()` After Every Small Mutation:**
   - Every requirement edit, question status toggle, deliverable checkbox, or scope item decision calls `reload()` (`useProject`), re-fetching the entire 11-table `GET /api/projects/[id]` payload.
5. **Image Optimization:**
   - Uses raw `<img>` tags instead of `next/image` (and the referenced `images/*.jpg` files are currently missing).
6. **Font Loading:**
   - Uses `next/font/google` (`Fraunces`, `Manrope`, `JetBrains_Mono`) in `src/app/layout.tsx`, which self-hosts fonts at build time and prevents layout shift.
7. **Bundle Size:**
   - Dependencies are lean (`next`, `react`, `motion`, `lucide-react`, `zod`, `drizzle-orm`, `pg`). No heavyweight graph library or GSAP is bundled. Actual client bundle size is **NOT VERIFIED** without `next build`.
