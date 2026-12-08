# BriefReady — UI/UX & Motion Design Audit

**Files Audited:** `src/app/globals.css`, `src/app/layout.tsx`, `src/app/page.tsx`, `src/components/**`, `src/app/(auth)/**`, `src/app/app/**`  
**Live Browser Inspection:** **NOT VERIFIED** (no running server/dependencies in environment). Findings below are from thorough JSX/CSS/Motion code inspection.

---

## 1. Visual System & Aesthetics

- **Strengths:** Cohesive editorial-ledger design language (`--bg: #f2eee5` ivory paper / `#0d1015` ink navy), distinct semantic accents (`--teal`, `--amber`, `--coral`, `--lavender`), custom variable serif display font (`Fraunces`) paired with `Manrope` and `JetBrains Mono`, and ruled hairline grids instead of generic SaaS card grids.
- **Issues Found:**
  1. **5 Broken `<img>` Elements (Critical Visual Defect):** `public/images/` does not exist, so `images/dossier.jpg` (`hero.tsx`), `images/annotations.jpg`, `images/drafting.jpg`, `images/ink-field.jpg` (`sections.tsx`), and `images/drafting.jpg` (`auth-shell.tsx`) will all render as broken image icons.
  2. **`.print-only` Visible on Screen (`globals.css:221-223`, `brief/page.tsx:462`):** `.print-only` is set to `display: block !important` inside `@media print`, but has no `display: none` rule outside `@media print`, causing the print footer to appear on screen.

---

## 2. Motion Design Audit

- **Library Used:** `motion` (`motion/react` v15.0.1). **GSAP / ScrollTrigger are NOT installed or used** (contrary to the intended GSAP/ScrollTrigger/pinned-section direction; `README.md` notes Motion was chosen instead).
- **What Is Implemented:** Entrance animations in `Hero` (`hero.tsx`), `whileInView` fade/slide reveals in `sections.tsx` and `chapters.tsx`, and SVG `pathLength` draw-in in `ChapterDependencies` (`chapters.tsx:435-445`).
- **Broken / Missing Motion:**
  1. **Dead Scroll Hooks (`chapters.tsx:117-121`):** `ChapterAmbiguity` initializes `useScroll` + `useSpring` (`highlight`) and never binds `highlight` to any element.
  2. **Broken Linking Line (`chapters.tsx:248-249,331`):** `ChapterEvidence` initializes `progress = useMotionValue(0)` and `width = useSpring(progress, ...)` and passes `style={{ width }}` to the linking rule, but `progress` is never updated from `0`—so the line has `0px` width.
  3. **Pre-Highlighted Text (`chapters.tsx:148-163`):** `ChapterAmbiguity` sets `style={{ backgroundImage: ... }}` immediately on render, so the `whileInView` highlight animation has no visible transition.
  4. **No Pinned Sections or Parallax:** Despite editorial chapter structure, there are no sticky/pinned scroll-driven sequences or parallax layers.
  5. **Reduced Motion:** `globals.css:196-206` handles CSS animations/transitions, and `Motion` respects `prefers-reduced-motion` if configured, though `<MotionConfig reducedMotion="user">` is not wrapped around the app.

---

## 3. Interaction & Workflow UX Issues

1. **Missing Project Settings / Edit / Delete UI:** Users have no way to rename a project, edit the client name, or delete a project from the UI.
2. **Broken Active Nav Highlighting (`src/components/nav.tsx:33`):** `pathname.startsWith(item.href)` highlights `/app/projects` when on `/app/projects/new`, and highlights `01 Dossier` on all project sub-tabs.
3. **No Cross-Pane Scroll Sync (`evidence/page.tsx`):** Clicking a highlighted span or requirement selects it, but does not scroll the corresponding pane to the linked item.
4. **Graph-to-Evidence Deep Link Missing (`graph/page.tsx:361`):** `"View requirement"` navigates to `/evidence` without selecting the requirement.
5. **Unhelpful 409 Error Toast/Banner (`scopeguard/page.tsx:74-78`):** Displays `"The request could not be completed."` instead of the server's `message`.
6. **Baseline History Read-Only Summary Only (`baseline/page.tsx:182-206`):** Cannot expand or inspect a historical baseline snapshot.
7. **Brief Autosave Error on `+ Add entry` (`brief/page.tsx:423`):** Immediately triggers a failing 400 save if the user doesn't type within 1.6s.

---

## 4. Accessibility & Responsiveness

- **Good:** Semantic headings, `:focus-visible` ring (`2px solid var(--teal)`), `aria-label` on icon buttons and SVG graphs, `role="dialog"` + `aria-modal="true"` on modals, `aria-pressed` on `ThemeToggle`.
- **Gaps:**
  - `SiteNav` mobile hamburger (`sections.tsx:73-81`) lacks `aria-expanded={open}`.
  - Modals (`brief/page.tsx`, `baseline/page.tsx`) lack Escape-key dismissal and focus trapping.
  - `BriefPage` entry action buttons (`brief/page.tsx:359`) use `opacity-0 group-hover:opacity-100 focus-within:opacity-100`—usable via keyboard, but invisible on touch/mobile until tapped.
  - `DeliverableEditor` (`deliverables/page.tsx:340,382`) uses hardcoded `id="dd-t"`, `id="dd-d"`, etc.—if multiple deliverables were ever expanded, IDs would collide (currently `expanded` is single-ID, so safe for now).
