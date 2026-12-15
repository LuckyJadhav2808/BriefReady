# BriefReady

**Know what was agreed. Clarify what wasn't.**

BriefReady is an evidence-first project clarity and scope protection platform for freelancers and agencies. It turns raw client emails, briefs, and discovery call transcripts into verified requirements, a live dependency board, client clarification portals, an adversarially stress-tested project brief, and immutable baselines guarded against scope creep.

---

## Live Demo & Judge Access

- **Live App:** [https://brief-ready-neon.vercel.app](https://brief-ready-neon.vercel.app)
- **One-Click Demo:** Click **One-Click Demo Workspace** on `/signin`, or sign in directly with:
  - **Email:** `demo@briefready.app`
  - **Password:** `Demo@BriefReady2026`

---

## Core Systems & Features

| System | What it does |
| --- | --- |
| **Client Request & Intake** | Stores the immutable client request or discovery call transcript, tracks pre-kickoff Client Homework & Readiness, and surfaces Scope Clarity health at a glance. |
| **Requirements & Evidence Ledger** | Full-width traceability between the client's verbatim words and extracted requirements (`Confirmed`, `Unclear`, `Missing`) with character-for-character span verification, domain-aware gap detection, and full CRUD editing. |
| **Dependencies (`DependencyBoard`)** | Interactive HTML stage-column board with live SVG Bézier connectors showing which unresolved client decisions block downstream features, with hover/click path tracing and custom dependency links. |
| **Open Questions & Client Portal (`/share/[token]`)** | Prioritized clarification queue with Email/Slack outreach composer, one-click **Sync answers → Brief**, and a no-login **Client Clarification Portal** where clients answer questions, submit kickoff assets, choose a delivery trade-off (`Standard`, `Fast-Track MVP`, `Phased`), and sign off on the baseline. |
| **Project Brief & Red-Team Audit** | Full-width inline Brief editor with provenance tags (`Client`, `AI`, `Note`), streaming **AI Executive Summary**, **Red-Team My Brief** adversarial loophole audit (with 1-click *Add to Brief* / *Ask client* fixes), and Markdown / JSON / Print-PDF export. |
| **Tasks & Kanban** | Drag-and-drop deliverables board and sortable list view with per-card acceptance criteria progress bars. |
| **Approved Baseline & Version History** | Locks an immutable JSONB snapshot of the brief, requirements, deliverables, criteria, and original request, with visual version diffing. |
| **Scope Check (`ScopeGuard`)** | Compares new client follow-up messages against the locked baseline, estimates `+Hours / +$` change orders, tracks **Revision-Round Burn** against the contract cap, promotes accepted scope to new brief revisions, and drafts 3-tone boundary-safe client replies. |

---

## Tech Stack

| Layer | Choice |
| --- | --- |
| **Framework** | Next.js 16 (App Router) · React 19 · TypeScript |
| **Database & ORM** | PostgreSQL (Neon) · Drizzle ORM (`drizzle-kit push`) |
| **Auth** | HTTP-only `SameSite=Lax` session cookies + salted `scrypt` password hashes + Demo workspace seeding |
| **AI & Validation** | Vercel AI SDK (`ai`, `@ai-sdk/react`) · Zod schemas · Gemini / OpenAI / Anthropic / OpenRouter + deterministic rule-engine fallback |
| **State & URL** | TanStack Query (`HydrationBoundary` SSR prefetch) · `nuqs` URL state |
| **Styling & Motion** | Tailwind CSS v4 · Radix UI · Lucide icons · Motion · Recharts |

---

## Run Locally

### Prerequisites
- **Node.js 20+** and `npm`
- A **PostgreSQL** database (e.g. [Neon](https://neon.tech) or local Postgres)

### 1. Clone & Install

```bash
git clone https://github.com/LuckyJadhav2808/BriefReady.git
cd BriefReady
npm install
```

### 2. Configure `.env`

Copy `.env.example` to `.env`:

```bash
# macOS / Linux
cp .env.example .env

# Windows PowerShell
Copy-Item .env.example .env
```

Edit `.env` and set your database, session secret, and optional AI key:

```env
# Required: PostgreSQL connection string
DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/DB_NAME?sslmode=require"

# Required in production: random 32+ char secret for session signing
SESSION_SECRET="replace-with-a-random-32-char-secret"

# Optional: Public origin for password-reset & share links
APP_ORIGIN="http://localhost:3000"

# Optional AI Provider (set one; if omitted, BriefReady uses its deterministic rule engine)
GEMINI_API_KEY=""
# OPENAI_API_KEY=""
# ANTHROPIC_API_KEY=""
# OPENROUTER_API_KEY=""
```

> **Note:** BriefReady is fully functional even without an AI API key — `src/lib/ai/extract.ts` and `src/lib/ai/scope.ts` automatically fall back to a deterministic domain-aware rule engine.

### 3. Push Database Schema & Start

```bash
npx drizzle-kit push
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### 4. Production Build

```bash
npm run build
npm start
```

---

## Environment Variables Reference

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | **Yes** | PostgreSQL connection string |
| `SESSION_SECRET` | Recommended | Secret used for session/token signing |
| `APP_ORIGIN` | No | Base URL for reset links and share portal previews (defaults to `http://localhost:3000`) |
| `EMAIL_DEV_MODE` | No | Set `true` in dev to return password-reset links in API responses |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | No | Enables Google Gemini extraction & Red-Team audit |
| `OPENAI_API_KEY` / `OPENAI_MODEL` | No | Enables OpenAI extraction & Red-Team audit |
| `ANTHROPIC_API_KEY` / `ANTHROPIC_MODEL` | No | Enables Anthropic Claude extraction & Red-Team audit |
| `OPENROUTER_API_KEY` / `OPENROUTER_MODEL` | No | Enables OpenRouter models |

---

## Project Structure

```text
src/
├── app/
│   ├── page.tsx                         Public landing page
│   ├── (auth)/                          signin · signup · forgot · reset
│   ├── share/[token]/                   No-login Client Clarification & Sign-Off Portal
│   ├── app/                             Authenticated workspace shell
│   │   ├── page.tsx                     Workspace Overview & Scope Health
│   │   ├── projects/                    Projects directory & new brief intake
│   │   └── projects/[id]/
│   │       ├── page.tsx                 Client Request & Homework rail
│   │       ├── evidence/                Requirements & Evidence Ledger
│   │       ├── graph/                   Dependencies (DependencyBoard)
│   │       ├── questions/               Open Questions & Share controls
│   │       ├── brief/                   Project Brief, AI Summary & Red-Team Audit
│   │       ├── deliverables/            Tasks & Kanban board
│   │       ├── baseline/                Approved Baseline & version diffs
│   │       └── scopeguard/              Scope Check, Burn Meter & Client Reply
│   └── api/                             Next.js Route Handlers
├── components/
│   ├── app/                             DependencyBoard, OverviewWorkspace, OverviewChart, ScopeClarityRing
│   ├── landing/                         Mark logo, hero, interactive chapters
│   └── ui/                              Design-system primitives
├── db/
│   ├── index.ts                         Drizzle + pg pool
│   └── schema.ts                        PostgreSQL schema
└── lib/
    ├── ai/                              provider.ts, extract.ts, scope.ts
    ├── auth.ts                          scrypt hashing, HTTP-only sessions
    ├── brief.ts                         Brief section model & Markdown export
    ├── demo.ts                          Seeded showcase demo workspace
    └── graph.ts                         Dependency graph builder
```

---

## Verification & Testing

- `npx tsc --noEmit` — passes with zero TypeScript errors.
- `npm run test:workflow` — exercises the end-to-end API workflow (`scripts/verify-workflow.mjs`).
- `npm run test:brave` — headless browser E2E verification (`scripts/verify-brave-e2e.mjs`).

---

## Roadmap

- **PDF & Docx Branded Exports:** Direct server-side PDF/Docx generation with studio letterhead.
- **Slack & Email Inbound Sync:** Auto-ingest client replies directly into Scope Check and Open Questions.
- **Multi-Seat Agency Workspaces:** Team roles, client approval audit trails, and invoice/retainer webhooks.
