"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { motion, useScroll, useTransform } from "motion/react";
import { Arrow } from "./marks";

interface HeroItem {
  id: string;
  title: string;
  classification: "confirmed" | "unclear" | "missing";
  span: string | null;
  range: string;
  note: string;
}

const HERO_ITEMS: HeroItem[] = [
  {
    id: "checkout",
    title: "Checkout with card payments",
    classification: "confirmed",
    span: "Can you add a checkout with card payments?",
    range: "span[94..136] · verified",
    note: "Explicit client request, verbatim.",
  },
  {
    id: "timing",
    title: "Launch timeline & date",
    classification: "unclear",
    span: "get the site live soon",
    range: "span[36..58] · hedged",
    note: "Mentioned, but no committed date.",
  },
  {
    id: "perf",
    title: "Performance threshold",
    classification: "unclear",
    span: "make it fast",
    range: "span[143..155] · unmeasured",
    note: "Subjective adjective — needs target.",
  },
  {
    id: "provider",
    title: "Payment provider & tax rules",
    classification: "missing",
    span: null,
    range: "no source span",
    note: "Absent from the client request.",
  },
];

const CLS_BADGE: Record<HeroItem["classification"], { label: string; cls: string; dot: string }> = {
  confirmed: {
    label: "Confirmed",
    cls: "border-teal/35 bg-teal-soft text-teal",
    dot: "bg-teal",
  },
  unclear: {
    label: "Unclear",
    cls: "border-amber/35 bg-amber-soft text-amber",
    dot: "bg-amber",
  },
  missing: {
    label: "Missing",
    cls: "border-coral/35 bg-coral-soft text-coral",
    dot: "bg-coral",
  },
};

const STAGES = [
  {
    n: "01",
    title: "Raw conversation",
    body: "Preserved verbatim as an immutable source record — never rewritten.",
    tone: "text-coral",
  },
  {
    n: "02",
    title: "Verified evidence",
    body: "Every requirement is matched character-for-character to a client span.",
    tone: "text-amber",
  },
  {
    n: "03",
    title: "Protected baseline",
    body: "Unresolved gaps become ordered questions before scope can drift.",
    tone: "text-teal",
  },
];

export function Hero() {
  const heroRef = useRef<HTMLElement>(null);
  const [selectedId, setSelectedId] = useState<string>("checkout");

  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"],
  });

  const hillBackY = useTransform(scrollYProgress, [0, 1], [0, 42]);
  const hillMidY = useTransform(scrollYProgress, [0, 1], [0, 24]);
  const hillFrontY = useTransform(scrollYProgress, [0, 1], [0, -14]);
  const plateY = useTransform(scrollYProgress, [0, 1], [0, -18]);

  const activeItem = HERO_ITEMS.find((x) => x.id === selectedId) ?? HERO_ITEMS[0];

  return (
    <section ref={heroRef} className="relative pb-14 pt-4 md:pb-20 md:pt-6">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-[#0d0f12] md:h-28"
      />
      <div className="relative mx-auto max-w-[1600px] px-4 md:px-8">
        {/* ---- Large rounded atmospheric canvas ---- */}
        <div
          className="relative overflow-hidden rounded-[26px] border-2 border-ink shadow-[var(--shadow-lg)] dark:border dark:border-rule md:rounded-[38px]"
          style={{
            background:
              "linear-gradient(180deg, var(--sky-top) 0%, var(--sky-mid) 52%, var(--sky-bottom) 100%)",
          }}
        >
          {/* Subtle topographic contour lines */}
          <svg
            aria-hidden
            viewBox="0 0 1440 720"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 h-full w-full opacity-35"
          >
            <path
              d="M-60 150 C 240 90, 420 220, 740 160 C 1020 110, 1220 190, 1500 130"
              fill="none"
              stroke="var(--rule)"
              strokeWidth="1"
            />
            <path
              d="M-60 240 C 280 180, 500 290, 800 230 C 1090 175, 1270 255, 1500 205"
              fill="none"
              stroke="var(--rule)"
              strokeWidth="1"
              strokeDasharray="5 7"
            />
            <path
              d="M-60 330 C 310 270, 540 370, 860 310 C 1140 260, 1300 330, 1500 285"
              fill="none"
              stroke="var(--rule-soft)"
              strokeWidth="1"
            />
          </svg>

          {/* Left & Right illustrated terrace/canyon silhouettes */}
          <svg
            aria-hidden
            viewBox="0 0 1440 760"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 h-full w-full"
          >
            {/* Left terrace */}
            <path
              d="M0 170 C 90 190, 150 250, 175 340 C 195 410, 130 470, 210 560 L 0 560 Z"
              fill="var(--hill-1)"
              opacity="0.55"
            />
            {/* Right terrace */}
            <path
              d="M1440 140 C 1340 175, 1280 245, 1255 330 C 1235 405, 1300 470, 1220 560 L 1440 560 Z"
              fill="var(--hill-1)"
              opacity="0.55"
            />
          </svg>

          {/* Parallax rolling hills framing the lower half */}
          <motion.svg
            aria-hidden
            viewBox="0 0 1440 360"
            preserveAspectRatio="none"
            style={{ y: hillBackY }}
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[52%] w-full"
          >
            <path
              d="M0 160 C 260 65, 520 220, 790 120 C 1040 30, 1250 150, 1440 90 L 1440 360 L 0 360 Z"
              fill="var(--hill-1)"
            />
          </motion.svg>

          <motion.svg
            aria-hidden
            viewBox="0 0 1440 320"
            preserveAspectRatio="none"
            style={{ y: hillMidY }}
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[42%] w-full"
          >
            <path
              d="M0 120 C 310 210, 580 55, 890 155 C 1130 230, 1300 105, 1440 145 L 1440 320 L 0 320 Z"
              fill="var(--hill-2)"
            />
          </motion.svg>

          <motion.svg
            aria-hidden
            viewBox="0 0 1440 260"
            preserveAspectRatio="none"
            style={{ y: hillFrontY }}
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[28%] w-full"
          >
            <path
              d="M0 140 C 290 50, 560 190, 860 110 C 1120 40, 1290 135, 1440 85 L 1440 260 L 0 260 Z"
              fill="var(--hill-3)"
              opacity="0.92"
            />
            {/* Connecting pathway line across the hills */}
            <path
              d="M80 185 C 340 115, 620 210, 920 135 C 1150 75, 1310 150, 1410 115"
              fill="none"
              stroke="var(--bg)"
              strokeOpacity="0.35"
              strokeWidth="1.5"
              strokeDasharray="6 6"
            />
          </motion.svg>

          {/* ---- Foreground Content ---- */}
          <div className="relative z-10 px-4 pb-6 pt-8 sm:px-5 md:px-12 md:pb-12 md:pt-16">
            {/* Centered Editorial Header */}
            <div className="mx-auto max-w-4xl text-center">
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
                className="inline-flex items-center gap-2.5 rounded-full border border-rule bg-surface/85 px-4 py-1.5 text-xs font-medium text-ink-2 shadow-[var(--shadow-sm)] backdrop-blur-sm"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-teal" />
                From scattered conversations to project clarity
              </motion.div>

              <h1 className="mt-6 font-display text-[clamp(1.95rem,5.5vw,4.5rem)] font-semibold leading-[1.04] tracking-[-0.03em] text-ink sm:mt-7">
                <motion.span
                  className="block"
                  initial={{ opacity: 0, y: 24 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.75, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
                >
                  Every project starts with a conversation.
                </motion.span>
                <motion.span
                  className="mt-1.5 block text-teal"
                  initial={{ opacity: 0, y: 24 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.75, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
                >
                  Clarity is what turns it into a plan.
                </motion.span>
              </h1>

              <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.7, delay: 0.35 }}
                className="mx-auto mt-6 max-w-xl text-base leading-relaxed text-ink-2 md:text-[1.0625rem]"
              >
                Turn informal client messages into evidence-backed requirements,
                ordered clarification questions, and an approved baseline that
                guards your scope.
              </motion.p>

              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.45 }}
                className="mt-8 flex flex-wrap items-center justify-center gap-3.5"
              >
                <Link
                  href="/signup"
                  className="group inline-flex w-full items-center justify-center gap-2.5 rounded-full bg-ink px-7 py-3.5 text-xs font-semibold text-bg shadow-[var(--shadow-sm)] transition-all duration-150 hover:-translate-y-0.5 sm:w-auto"
                >
                  Create your first brief
                  <Arrow className="h-3 w-7 transition-transform duration-300 group-hover:translate-x-1" />
                </Link>
                <Link
                  href="#how"
                  className="inline-flex w-full items-center justify-center gap-2.5 rounded-full border border-rule-strong bg-surface/85 px-7 py-3.5 text-xs font-semibold text-ink backdrop-blur-sm transition-colors duration-150 hover:bg-surface sm:w-auto"
                >
                  Explore how it works
                </Link>
              </motion.div>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.6, delay: 0.55 }}
                className="mt-4"
              >
                <Link
                  href="/signin"
                  className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-3 underline decoration-rule underline-offset-4 transition-colors hover:text-teal"
                >
                  Or try the pre-seeded live demo →
                </Link>
              </motion.div>
            </div>

            {/* ---- Integrated BriefReady Workspace emerging from the terrain ---- */}
            <motion.div
              style={{ y: plateY }}
              initial={{ opacity: 0, y: 36 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.9, delay: 0.5, ease: [0.16, 1, 0.3, 1] }}
              className="mx-auto mt-12 max-w-5xl"
            >
              <div className="overflow-hidden rounded-xl border border-rule bg-bg/95 shadow-[var(--shadow-lg)] backdrop-blur-md">
                {/* Workspace top chrome */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule bg-surface px-4 py-3 md:px-6">
                  <div className="flex items-center gap-3">
                    <span className="h-2.5 w-2.5 rounded-full bg-teal" />
                    <span className="label text-ink-3">
                      Evidence Ledger · Acme Storefront
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="mono text-[0.6875rem] text-teal">
                      {activeItem.range}
                    </span>
                    <span className="hidden border border-rule px-2 py-0.5 text-[0.625rem] font-bold uppercase tracking-[0.12em] text-ink-3 sm:inline-block">
                      Click any item to trace
                    </span>
                  </div>
                </div>

                {/* Split-screen Evidence Ledger Preview */}
                <div className="grid grid-cols-1 lg:grid-cols-[0.95fr_1.05fr]">
                  {/* Left: Immutable Client Request */}
                  <div className="min-w-0 border-b border-rule p-4 sm:p-5 md:p-6 lg:border-b-0 lg:border-r">
                    <div className="label mb-3 flex items-center justify-between text-ink-4">
                      <span>Original client request</span>
                      <span className="mono normal-case tracking-normal">immutable</span>
                    </div>
                    <p className="font-mono text-[0.8125rem] leading-[1.95] text-ink-2 md:text-sm">
                      “Hi — we need to{" "}
                      <button
                        type="button"
                        onClick={() => setSelectedId("timing")}
                        className={`px-1 transition-colors ${
                          selectedId === "timing"
                            ? "bg-amber text-bg"
                            : "bg-amber-soft text-amber hover:bg-amber/25"
                        }`}
                      >
                        get the site live soon
                      </button>
                      . It should feel modern and intuitive.{" "}
                      <button
                        type="button"
                        onClick={() => setSelectedId("checkout")}
                        className={`px-1 transition-colors ${
                          selectedId === "checkout"
                            ? "bg-teal text-bg"
                            : "bg-teal-soft text-teal hover:bg-teal/25"
                        }`}
                      >
                        Can you add a checkout with card payments?
                      </button>{" "}
                      Also{" "}
                      <button
                        type="button"
                        onClick={() => setSelectedId("perf")}
                        className={`px-1 transition-colors ${
                          selectedId === "perf"
                            ? "bg-amber text-bg"
                            : "bg-amber-soft text-amber hover:bg-amber/25"
                        }`}
                      >
                        make it fast
                      </button>
                      .”
                    </p>

                    <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-rule pt-3 text-[0.6875rem] text-ink-4">
                      <span>{activeItem.note}</span>
                      <span className="mono text-teal">
                        {activeItem.span ? "✓ span verified" : "⚠ absent from source"}
                      </span>
                    </div>
                  </div>

                  {/* Right: Extracted Requirements */}
                  <div className="min-w-0 divide-y divide-[var(--rule)]">
                    {HERO_ITEMS.map((item) => {
                      const meta = CLS_BADGE[item.classification];
                      const active = selectedId === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setSelectedId(item.id)}
                          className={`flex w-full min-w-0 items-start justify-between gap-2.5 px-4 py-3 text-left transition-colors sm:gap-3 sm:px-5 sm:py-3.5 ${
                            active ? "bg-surface-2" : "hover:bg-surface/60"
                          }`}
                        >
                          <div className="flex min-w-0 flex-1 items-start gap-2.5 sm:gap-3">
                            <span
                              className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${meta.dot}`}
                              aria-hidden
                            />
                            <div className="min-w-0 flex-1">
                              <div className="text-sm font-semibold text-ink">
                                {item.title}
                              </div>
                              <div className="mono mt-0.5 truncate text-[0.6875rem] text-ink-4">
                                {item.span ? `“${item.span}”` : "— no sentence exists —"}
                              </div>
                            </div>
                          </div>
                          <span
                            className={`shrink-0 border px-2 py-0.5 text-[0.5625rem] font-bold uppercase tracking-[0.12em] ${meta.cls}`}
                          >
                            {meta.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Bottom status strip */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-rule bg-surface px-4 py-2.5 text-[0.6875rem] text-ink-3 md:px-6">
                  <span className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-teal" />
                    Never presents an assumption as a confirmed client requirement
                  </span>
                  <span className="mono text-ink-4">
                    1 confirmed · 2 unclear · 1 missing
                  </span>
                </div>
              </div>
            </motion.div>
          </div>
        </div>

        {/* ---- Transformation Strip beneath the canvas ---- */}
        <div className="mt-8 grid gap-px border border-rule bg-rule md:mt-10 md:grid-cols-3">
          {STAGES.map((s, i) => (
            <motion.div
              key={s.n}
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-60px" }}
              transition={{ duration: 0.55, delay: i * 0.1 }}
              className="relative bg-bg px-6 py-6"
            >
              <div className="flex items-baseline gap-4">
                <span className={`font-display text-3xl leading-none ${s.tone}`}>
                  {s.n}
                </span>
                <h2 className="font-display text-lg leading-tight text-ink">
                  {s.title}
                </h2>
              </div>
              <p className="mt-2.5 text-sm leading-relaxed text-ink-3">{s.body}</p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
