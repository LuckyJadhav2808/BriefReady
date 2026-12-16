"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { Mark, Tick } from "./marks";
import { ThemeToggle } from "@/components/theme-toggle";

/* ================================================================
   Navigation
   ================================================================ */

export function SiteNav() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const [activeHref, setActiveHref] = useState("#product");

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  const links = [
    { href: "#product", label: "Product" },
    { href: "#how", label: "How it works" },
    { href: "#innovations", label: "Innovations" },
    { href: "#about", label: "About" },
  ];

  return (
    <header
      className={`no-print sticky top-0 z-50 border-b bg-[#0d0f12] text-[#faf9f6] transition-all duration-300 ${
        scrolled
          ? "border-white/15 bg-[#0d0f12]/95 backdrop-blur-md"
          : "border-white/10"
      }`}
    >
      <div className="mx-auto flex h-16 max-w-[1600px] items-center justify-between gap-3 px-4 sm:gap-6 sm:px-5 md:px-8">
        <Link href="/" className="flex shrink-0 items-center gap-2.5 text-[#faf9f6] sm:gap-3">
          <Mark className="h-5 w-5 text-[#2dd4bf]" />
          <span className="font-display text-base font-semibold tracking-tight sm:text-lg">
            Brief<span className="text-[#2dd4bf]">Ready</span>
          </span>
        </Link>

        <nav
          aria-label="Primary"
          className="hidden items-center gap-1 rounded-full border border-white/15 bg-white/10 p-1 shadow-[var(--shadow-sm)] backdrop-blur-md md:flex"
        >
          {links.map((l) => {
            const active = activeHref === l.href;
            return (
              <a
                key={l.href}
                href={l.href}
                onClick={() => setActiveHref(l.href)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-all ${
                  active
                    ? "bg-white font-semibold text-[#0d0f12] shadow-[var(--shadow-sm)]"
                    : "text-white/75 hover:bg-white/10 hover:text-white"
                }`}
              >
                {l.label}
              </a>
            );
          })}
        </nav>

        <div className="flex items-center gap-2.5">
          <ThemeToggle />
          <Link
            href="/signin"
            className="hidden rounded-full px-3 py-1.5 text-xs font-medium text-white/85 transition-colors hover:bg-white/10 hover:text-white sm:inline-flex"
          >
            Sign in
          </Link>
          <Link
            href="/signup"
            className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-[#0d0f12] transition-transform duration-150 hover:-translate-y-px hover:bg-white/90 sm:px-4 sm:py-2"
          >
            Get started
          </Link>
          <button
            type="button"
            aria-label="Menu"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            className="flex h-9 w-9 flex-col items-center justify-center gap-1.5 rounded-xl border border-white/20 md:hidden"
          >
            <span className="h-px w-4 bg-white" />
            <span className="h-px w-4 bg-white" />
          </button>
        </div>
      </div>

      {open && (
        <div className="border-t border-white/10 bg-[#0d0f12] px-5 py-4 md:hidden">
          <div className="flex flex-col gap-3">
            {links.map((l) => (
              <a
                key={l.href}
                href={l.href}
                onClick={() => setOpen(false)}
                className="py-1 text-sm font-semibold uppercase tracking-[0.12em] text-white/85"
              >
                {l.label}
              </a>
            ))}
            <Link
              href="/signin"
              className="py-1 text-sm font-semibold uppercase tracking-[0.12em] text-ink-2"
            >
              Sign in
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}

/* ================================================================
   Innovations showcase
   ================================================================ */

const INNOVATIONS = [
  {
    n: "I",
    id: "evidence",
    name: "Evidence Ledger",
    claim: "No requirement without a receipt.",
    body: "Split-screen investigation: the client's words on the left, extracted requirements on the right, a live link between them. Click either side and the other highlights. Quotations are matched character-for-character against the original — if a span cannot be verified, the item is flagged for human review rather than dressed up as proof.",
    points: [
      "Three classifications held apart: confirmed, unclear, missing",
      "Provenance badges: client said · to be confirmed · AI suggestion · your note",
      "Manual requirements, inline editing, review states",
    ],
    image: "/images/annotations.svg",
    alt: "Close-up of annotated paper with underline marks",
    tone: "teal",
  },
  {
    n: "II",
    id: "graph",
    name: "Decision Impact Graph",
    claim: "Ask the question that unblocks the most.",
    body: "Unresolved decisions laid out as a directed graph across dependency layers. Edges are never invented: they come from a documented domain prerequisite ordering, or from shared terms literally present in both decisions — and every edge carries its rationale so you can audit it.",
    points: [
      "Zoom, pan, fit-to-view, dependency highlighting",
      "Verified vs inferred nodes distinguished visually",
      "Node panel links to the requirement and its clarification question",
    ],
    image: "/images/drafting.svg",
    alt: "Drafting instruments on graph paper",
    tone: "lavender",
  },
  {
    n: "III",
    id: "scopeguard",
    name: "ScopeGuard",
    claim: "Know the moment the boundary moves.",
    body: "Paste the next client message and it is compared against your approved baseline, statement by statement. Each item lands in one of four buckets — already included, modification, potential new scope, needs clarification — with the original requirement, the new wording, the evidence and the downstream deliverable impact.",
    points: [
      "Requires an explicit approved baseline before it will run",
      "Accept, reject or request clarification on every item",
      "Accepted changes promote into a new revision; v1 stays immutable",
    ],
    image: "/images/ink-field.svg",
    alt: "Deep ink surface with a single teal stroke",
    tone: "coral",
  },
];

export function Innovations() {
  return (
    <section id="innovations" className="border-b border-rule py-20 md:py-28">
      <div className="mx-auto max-w-[1600px] px-5 md:px-8">
        <div className="flex flex-wrap items-end justify-between gap-6 border-b border-rule pb-6">
          <div>
            <div className="label text-ink-4">Three flagship systems</div>
            <h2 className="mt-4 max-w-2xl font-display text-[clamp(2rem,4.5vw,3.75rem)] font-semibold leading-[1] tracking-[-0.02em]">
              Built to be inspected, not admired
            </h2>
          </div>
          <p className="max-w-sm text-sm leading-relaxed text-ink-3">
            Each one is a working interface in the product — not an illustration
            of one.
          </p>
        </div>

        <div className="mt-4">
          {INNOVATIONS.map((inn, i) => (
            <motion.article
              key={inn.id}
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-80px" }}
              transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
              className={`grid gap-8 border-b border-rule py-12 lg:grid-cols-12 lg:gap-12 ${
                i % 2 === 1 ? "lg:[direction:rtl]" : ""
              }`}
            >
              <div className="lg:col-span-5 lg:[direction:ltr]">
                <figure className="relative overflow-hidden rounded-2xl border border-rule bg-surface shadow-[var(--shadow-sm)]">
                  <Image
                    src={inn.image}
                    alt={inn.alt}
                    width={800}
                    height={640}
                    unoptimized
                    className="aspect-[5/4] w-full object-cover transition-transform duration-[1.2s] hover:scale-[1.03]"
                  />
                  <figcaption className="absolute left-0 top-0 border-b border-r border-rule bg-bg px-3.5 py-2">
                    <span className="font-display text-xl text-ink">{inn.n}</span>
                  </figcaption>
                </figure>
              </div>

              <div className="lg:col-span-7 lg:[direction:ltr]">
                <div className="flex items-baseline gap-4">
                  <span className="label text-ink-4">{inn.id}</span>
                  <span
                    className={`h-px flex-1 bg-rule ${
                      inn.tone === "teal"
                        ? "bg-teal/40"
                        : inn.tone === "lavender"
                          ? "bg-lavender/40"
                          : "bg-coral/40"
                    }`}
                  />
                </div>
                <h3 className="mt-4 font-display text-[clamp(1.75rem,3vw,2.75rem)] font-semibold leading-[1.03] tracking-[-0.02em]">
                  {inn.name}
                </h3>
                <p
                  className={`mt-3 font-display text-lg italic ${
                    inn.tone === "teal"
                      ? "text-teal"
                      : inn.tone === "lavender"
                        ? "text-lavender"
                        : "text-coral"
                  }`}
                >
                  {inn.claim}
                </p>
                <p className="mt-5 max-w-2xl text-[0.95rem] leading-relaxed text-ink-2">
                  {inn.body}
                </p>
                <ul className="mt-6 space-y-2.5">
                  {inn.points.map((p) => (
                    <li key={p} className="flex items-start gap-3 text-sm text-ink-3">
                      <Tick className="mt-1 h-3 w-3 shrink-0 text-teal" />
                      {p}
                    </li>
                  ))}
                </ul>
              </div>
            </motion.article>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ================================================================
   How it works
   ================================================================ */

const STEPS = [
  {
    n: "01",
    t: "Paste the request",
    d: "The original message goes in untouched. It is stored immutably and never rewritten by the system.",
  },
  {
    n: "02",
    t: "Read the ledger",
    d: "Confirmed, unclear and missing requirements side by side, each one bound to the exact span it came from.",
  },
  {
    n: "03",
    t: "Clear the blockers",
    d: "The impact graph orders your questions. Answers land as client-confirmed evidence, not as memory.",
  },
  {
    n: "04",
    t: "Approve a baseline",
    d: "An immutable version of the brief, requirements and deliverables — with your name and a timestamp.",
  },
  {
    n: "05",
    t: "Guard the scope",
    d: "Every later message is diffed against the baseline before anyone says yes to it.",
  },
];

export function HowItWorks() {
  return (
    <section id="how" className="border-b border-rule py-20 md:py-28">
      <div className="mx-auto max-w-[1600px] px-5 md:px-8">
        <div className="grid gap-10 lg:grid-cols-[0.36fr_0.64fr]">
          <div className="lg:sticky lg:top-24 lg:self-start">
            <div className="label text-ink-4">How it works</div>
            <h2 className="mt-4 font-display text-[clamp(2rem,4vw,3.25rem)] font-semibold leading-[1.02] tracking-[-0.02em]">
              Five moves from mess to baseline
            </h2>
            <p className="mt-5 max-w-sm text-sm leading-relaxed text-ink-3">
              The sequence matters. You cannot guard a scope you never defined,
              and you cannot define a scope you never evidenced.
            </p>
            <Link
              href="/signup"
              className="mt-7 inline-flex items-center gap-3 border border-rule-strong px-6 py-3.5 text-[0.75rem] font-bold uppercase tracking-[0.12em] text-ink transition-colors hover:bg-ink hover:text-bg"
            >
              Start with step one
            </Link>
          </div>

          <ol className="border-t border-rule">
            {STEPS.map((s, i) => (
              <motion.li
                key={s.n}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-60px" }}
                transition={{ duration: 0.55, delay: i * 0.08 }}
                className="group grid grid-cols-[4rem_1fr] gap-4 border-b border-rule py-7 transition-colors hover:bg-surface-2 md:grid-cols-[6rem_1fr] md:gap-8"
              >
                <span className="font-display text-3xl leading-none text-ink-4 transition-colors group-hover:text-teal md:text-5xl">
                  {s.n}
                </span>
                <div>
                  <h3 className="font-display text-xl text-ink md:text-2xl">
                    {s.t}
                  </h3>
                  <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink-3">
                    {s.d}
                  </p>
                </div>
              </motion.li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

/* ================================================================
   Benefits — editorial two-column measure, no card grid
   ================================================================ */

const BENEFITS = [
  {
    h: "You stop guessing what the client meant",
    p: "Ambiguity is surfaced as a first-class record instead of being quietly resolved by whoever is fastest to assume.",
  },
  {
    h: "You can prove where a requirement came from",
    p: "Every confirmed item carries a verbatim span. The argument about “who said what” ends before it starts.",
  },
  {
    h: "You ask questions in the order that matters",
    p: "Impact ranking means the first three answers usually dissolve a dozen downstream unknowns.",
  },
  {
    h: "You have a line to point at",
    p: "An approved baseline is a timestamped, immutable artefact — not a memory of a call from March.",
  },
];

export function Benefits() {
  return (
    <section id="product" className="border-b border-rule py-20 md:py-28">
      <div className="mx-auto max-w-[1600px] px-5 md:px-8">
        <div className="grid gap-12 lg:grid-cols-[0.44fr_0.56fr] lg:gap-20">
          <div>
            <div className="label text-ink-4">Why it exists</div>
            <h2 className="mt-4 font-display text-[clamp(2rem,4.5vw,3.5rem)] font-semibold leading-[1.02] tracking-[-0.02em] text-balance">
              Rework is almost never caused by a missing skill.
            </h2>
            <p className="mt-6 max-w-md text-[0.95rem] leading-relaxed text-ink-2">
              It is caused by two people carrying different versions of the same
              agreement, and neither of them being able to open the file where
              it was written down.
            </p>
            <div className="mt-8 border-l-2 border-teal pl-5">
              <p className="font-display text-lg italic leading-relaxed text-ink">
                “Never present an assumption as a confirmed client
                requirement.”
              </p>
              <p className="label mt-3 text-ink-4">The product&apos;s only rule</p>
            </div>
          </div>

          <div>
            {BENEFITS.map((b, i) => (
              <motion.div
                key={b.h}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-60px" }}
                transition={{ duration: 0.55, delay: i * 0.08 }}
                className="grid grid-cols-[2.5rem_1fr] gap-4 border-t border-rule py-6 md:gap-6"
              >
                <span className="mono text-xs text-ink-4">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <div>
                  <h3 className="font-display text-xl leading-snug text-ink md:text-[1.4rem]">
                    {b.h}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-3">{b.p}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ================================================================
   Final CTA + footer
   ================================================================ */

export function FinalCta() {
  return (
    <section
      className="relative overflow-hidden border-b border-rule py-24 md:py-36"
      style={{
        background:
          "linear-gradient(180deg, var(--bg) 0%, var(--sky-bottom) 65%, var(--sky-mid) 100%)",
      }}
    >
      <div className="pointer-events-none absolute inset-0 hairline-grid opacity-35" />
      <svg
        aria-hidden
        viewBox="0 0 1440 220"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-36 w-full opacity-70"
      >
        <path
          d="M0 120 C 280 40, 580 170, 900 85 C 1140 25, 1300 100, 1440 60 L 1440 220 L 0 220 Z"
          fill="var(--hill-1)"
        />
        <path
          d="M0 155 C 340 195, 680 85, 1020 145 C 1200 175, 1340 130, 1440 145 L 1440 220 L 0 220 Z"
          fill="var(--hill-2)"
        />
      </svg>
      <div className="relative z-10 mx-auto max-w-[1600px] px-5 text-center md:px-8">
        <motion.h2
          initial={{ opacity: 0, y: 26 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
          className="mx-auto max-w-4xl font-display text-[clamp(2.25rem,6vw,5rem)] font-semibold leading-[0.98] tracking-[-0.03em]"
        >
          Know what was agreed.
          <br />
          <em className="italic text-teal">Clarify what wasn&apos;t.</em>
        </motion.h2>
        <motion.div
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          transition={{ duration: 0.6, delay: 0.25 }}
          className="mt-10 flex flex-wrap items-center justify-center gap-4"
        >
          <Link
            href="/signup"
            className="rounded-full bg-ink px-7 py-3.5 text-xs font-semibold text-bg transition-transform duration-150 hover:-translate-y-0.5"
          >
            Create your first brief
          </Link>
          <Link
            href="#how"
            className="rounded-full border border-rule-strong bg-surface px-7 py-3.5 text-xs font-semibold text-ink transition-colors hover:bg-surface-2"
          >
            Explore how it works
          </Link>
        </motion.div>
        <p className="mx-auto mt-6 max-w-md text-sm text-ink-3">
          No credit card. Your first project, evidence ledger and baseline are
          free.
        </p>
      </div>
    </section>
  );
}

export function Footer() {
  const cols = [
    {
      h: "Product",
      links: [
        { href: "#product", label: "Overview" },
        { href: "#how", label: "How it works" },
        { href: "#innovations", label: "Innovations" },
      ],
    },
    {
      h: "Account",
      links: [
        { href: "/signin", label: "Sign in" },
        { href: "/signup", label: "Get started" },
        { href: "/app", label: "Workspace" },
      ],
    },
    {
      h: "Legal",
      links: [
        { href: "/legal/privacy", label: "Privacy" },
        { href: "/legal/terms", label: "Terms" },
      ],
    },
  ];

  return (
    <footer id="about" className="py-16 md:py-20">
      <div className="mx-auto max-w-[1600px] px-5 md:px-8">
        <div className="grid gap-10 border-b border-rule pb-12 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <div className="flex items-center gap-3">
              <Mark className="h-5 w-5 text-teal" />
              <span className="font-display text-lg font-semibold text-ink">
                Brief<span className="text-teal">Ready</span>
              </span>
            </div>
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-ink-3">
              An evidence-first project clarity and scope protection system for
              freelancers, studios and small delivery teams.
            </p>
            <p className="mono mt-5 text-[0.6875rem] text-ink-4">
              briefready · v1.0 · evidence-first
            </p>
          </div>

          {cols.map((c) => (
            <div key={c.h}>
              <div className="label text-ink-4">{c.h}</div>
              <ul className="mt-4 space-y-2.5">
                {c.links.map((l) => (
                  <li key={l.label}>
                    <Link
                      href={l.href}
                      className="text-sm text-ink-2 transition-colors hover:text-teal"
                    >
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-6 text-[0.6875rem] uppercase tracking-[0.12em] text-ink-4">
          <span>© {new Date().getFullYear()} BriefReady</span>
          <span>Every claim traces back to a sentence.</span>
        </div>
      </div>
    </footer>
  );
}
