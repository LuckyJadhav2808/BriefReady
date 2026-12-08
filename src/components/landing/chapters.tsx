"use client";

import { useRef, useState } from "react";
import {
  motion,
  useScroll,
  useTransform,
  useInView,
  useSpring,
} from "motion/react";

/* ================================================================
   Shared chapter frame — editorial numeral + generous whitespace
   ================================================================ */

function Chapter({
  n,
  kicker,
  title,
  children,
  tone = "text-ink",
  surface = false,
}: {
  n: string;
  kicker: string;
  title: React.ReactNode;
  children: React.ReactNode;
  tone?: string;
  surface?: boolean;
}) {
  const ref = useRef<HTMLElement>(null);
  const inView = useInView(ref, { once: true, margin: "-80px" });

  return (
    <section
      ref={ref}
      className={`relative overflow-hidden border-b border-rule py-20 md:py-28 ${
        surface ? "bg-surface" : "bg-bg"
      }`}
    >
      <div className="mx-auto max-w-[1600px] px-5 md:px-8">
        <div className="grid gap-10 lg:grid-cols-[7.5rem_1fr] lg:gap-14">
          <div className="relative">
            <div
              className={`font-display text-[clamp(4rem,8.5vw,7.5rem)] font-semibold leading-[0.82] tracking-tighter ${tone} lg:-ml-3`}
              aria-hidden
            >
              {n}
            </div>
          </div>
          <div className="min-w-0">
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={inView ? { opacity: 1, y: 0 } : {}}
              transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
            >
              <div className="label flex items-center gap-3 text-ink-4">
                <span className="h-px w-10 bg-rule-strong" />
                {kicker}
              </div>
              <h2 className="mt-5 max-w-3xl font-display text-[clamp(1.75rem,3.8vw,3.15rem)] font-semibold leading-[1.03] tracking-[-0.02em] text-balance">
                {title}
              </h2>
            </motion.div>
            <div className="mt-10">{children}</div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ================================================================
   01 — The conversation (scattered fragments -> highlighted)
   ================================================================ */

const MESSAGE = [
  { t: "Hey — we need to get the site live ", vague: false },
  { t: "soon", vague: true },
  { t: ". It should feel ", vague: false },
  { t: "modern and really intuitive", vague: true },
  { t: ". Can you add a checkout? Also make it ", vague: false },
  { t: "fast", vague: true },
  { t: ". We'd want it by ", vague: false },
  { t: "end of month probably", vague: true },
  { t: ". Something ", vague: false },
  { t: "like the one we saw last week, but better", vague: true },
  { t: ".", vague: false },
];

const MARGINALIA = [
  {
    head: "Two readings",
    body: "“Soon” resolves to end of this month for one person and end of next for another.",
    tone: "coral",
  },
  {
    head: "Unmeasurable",
    body: "“Modern” and “intuitive” name a feeling, not a condition anyone can test.",
    tone: "coral",
  },
  {
    head: "Probably",
    body: "A hedged date is not a date. Nothing downstream can be scheduled against it.",
    tone: "amber",
  },
  {
    head: "Reference unknown",
    body: "“The one we saw last week” is invisible to the team building it.",
    tone: "amber",
  },
];

export function ChapterAmbiguity() {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start 0.85", "end 0.45"],
  });
  const smooth = useSpring(scrollYProgress, { stiffness: 90, damping: 24 });
  const driftLeft = useTransform(smooth, [0, 1], [-14, 0]);
  const driftRight = useTransform(smooth, [0, 1], [18, 0]);

  return (
    <Chapter
      n="01"
      kicker="The conversation"
      title={
        <>
          One message. Four places where two people will{" "}
          <em className="italic text-coral">silently disagree</em>.
        </>
      }
      tone="text-coral"
    >
      <div ref={ref} className="grid gap-10 lg:grid-cols-[1.15fr_0.85fr]">
        <motion.div
          style={{ x: driftLeft }}
          className="relative rounded-xl border border-rule bg-surface px-6 py-7 shadow-[var(--shadow-sm)] md:px-8 md:py-9"
        >
          <div className="label mb-4 flex items-center justify-between text-ink-4">
            <span>Client message · 09:41</span>
            <span className="mono normal-case tracking-normal">unstructured</span>
          </div>
          <p className="font-mono text-[0.95rem] leading-[2.05] text-ink-2 md:text-base">
            {MESSAGE.map((seg, i) => (
              <motion.span
                key={i}
                className={
                  seg.vague
                    ? "relative px-0.5 decoration-coral/60 decoration-2 underline-offset-4"
                    : ""
                }
                initial={{ backgroundSize: "0% 100%" }}
                style={{
                  backgroundImage: seg.vague
                    ? "linear-gradient(var(--coral-soft), var(--coral-soft))"
                    : undefined,
                  backgroundRepeat: "no-repeat",
                }}
                whileInView={
                  seg.vague
                    ? {
                        backgroundSize: "100% 100%",
                        transition: { duration: 0.5, delay: 0.25 + i * 0.05 },
                      }
                    : {}
                }
                viewport={{ once: true, margin: "-40px" }}
              >
                {seg.t}
              </motion.span>
            ))}
          </p>
          <div className="mt-6 flex flex-wrap gap-2 border-t border-rule pt-4">
            {[
              "vague timeframe",
              "subjective quality",
              "hedged date",
              "missing reference",
            ].map((t) => (
              <span
                key={t}
                className="border border-coral/30 bg-coral-soft px-2.5 py-1 text-[0.625rem] font-bold uppercase tracking-[0.12em] text-coral"
              >
                {t}
              </span>
            ))}
          </div>
        </motion.div>

        <motion.div style={{ x: driftRight }} className="space-y-4">
          {MARGINALIA.map((m, i) => (
            <motion.div
              key={m.head}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-40px" }}
              transition={{ duration: 0.5, delay: i * 0.1 }}
              className="rounded-lg border border-rule bg-surface/60 p-4"
            >
              <div
                className={`label ${m.tone === "coral" ? "text-coral" : "text-amber"}`}
              >
                {m.head}
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-2">{m.body}</p>
            </motion.div>
          ))}
        </motion.div>
      </div>
    </Chapter>
  );
}

/* ================================================================
   02 — Finding clarity (Evidence Ledger + animated SVG link)
   ================================================================ */

const EVIDENCE = [
  {
    quote: "we need to get the site live soon",
    title: "Launch deadline exists",
    cls: "unclear",
    note: "Mentioned, not dated.",
  },
  {
    quote: "Can you add a checkout?",
    title: "Checkout required",
    cls: "confirmed",
    note: "Explicit request, verbatim.",
  },
  {
    quote: "make it fast",
    title: "Performance expectation",
    cls: "unclear",
    note: "No threshold given.",
  },
  {
    quote: null,
    title: "Payment provider undefined",
    cls: "missing",
    note: "Absent from the request entirely.",
  },
];

const CLS_STYLE = {
  confirmed: "border-teal/40 bg-teal-soft text-teal",
  unclear: "border-amber/40 bg-amber-soft text-amber",
  missing: "border-coral/40 bg-coral-soft text-coral",
} as const;

export function ChapterEvidence() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-100px" });

  return (
    <Chapter
      n="02"
      kicker="Finding clarity"
      title={
        <>
          Every requirement carries the sentence it came from — or an explicit
          admission that <em className="italic text-teal">no sentence exists</em>.
        </>
      }
      tone="text-teal"
      surface
    >
      <div ref={ref} className="relative">
        <div className="grid gap-8 lg:grid-cols-[0.95fr_1.05fr] lg:gap-14">
          {/* Source */}
          <div className="rounded-xl border border-rule bg-bg p-6 shadow-[var(--shadow-sm)]">
            <div className="label mb-4 flex items-center justify-between text-ink-4">
              <span>Original request</span>
              <span className="mono normal-case tracking-normal">immutable</span>
            </div>
            <p className="font-mono text-sm leading-[2] text-ink-2">
              “Hey —{" "}
              <mark className="bg-amber-soft px-1 text-amber">
                we need to get the site live soon
              </mark>
              . It should feel modern and really intuitive.{" "}
              <mark className="bg-teal-soft px-1 text-teal">
                Can you add a checkout?
              </mark>{" "}
              Also{" "}
              <mark className="bg-amber-soft px-1 text-amber">make it fast</mark>.
              We&apos;d want it by end of month probably.”
            </p>
            <div className="mt-5 border-t border-rule pt-4 text-xs text-ink-4">
              Source spans are matched character-for-character against this text
              before they are accepted as evidence.
            </div>
          </div>

          {/* Extracted */}
          <div className="relative">
            <div className="label mb-4 text-ink-4">Extracted requirements</div>
            <div className="space-y-3">
              {EVIDENCE.map((e, i) => (
                <motion.div
                  key={e.title}
                  initial={{ opacity: 0, x: 18 }}
                  animate={inView ? { opacity: 1, x: 0 } : {}}
                  transition={{ duration: 0.5, delay: 0.12 + i * 0.12 }}
                  className="rounded-lg border border-rule bg-bg p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-display text-base text-ink">
                        {e.title}
                      </div>
                      <div className="mt-1.5 text-xs text-ink-3">
                        {e.quote ? (
                          <>
                            <span className="mono text-ink-4">↳ </span>
                            <span className="italic">“{e.quote}”</span>
                          </>
                        ) : (
                          <span className="text-coral">No source span exists</span>
                        )}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 border px-2 py-0.5 text-[0.625rem] font-bold uppercase tracking-[0.12em] ${CLS_STYLE[e.cls as keyof typeof CLS_STYLE]}`}
                    >
                      {e.cls}
                    </span>
                  </div>
                  <div className="mt-2 text-[0.6875rem] uppercase tracking-[0.1em] text-ink-4">
                    {e.note}
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        </div>

        {/* Animated linking rule */}
        <motion.div
          initial={{ scaleX: 0 }}
          animate={inView ? { scaleX: 1 } : {}}
          transition={{ duration: 1.0, delay: 0.4, ease: [0.16, 1, 0.3, 1] }}
          className="mx-auto mt-10 hidden h-px w-full origin-left bg-teal lg:block"
        />
        <motion.p
          initial={{ opacity: 0 }}
          animate={inView ? { opacity: 1 } : {}}
          transition={{ duration: 0.6, delay: 0.9 }}
          className="mt-3 hidden text-center text-xs uppercase tracking-[0.16em] text-ink-4 lg:block"
        >
          source → verified span → requirement → review state
        </motion.p>
      </div>
    </Chapter>
  );
}

/* ================================================================
   03 — Understanding dependencies (Interactive SVG Decision Graph)
   ================================================================ */

const NODES = [
  {
    id: 0,
    x: 40,
    y: 150,
    w: 215,
    label: "Payment method not specified",
    tone: "coral",
    rationale: "Root unknown — blocks provider choice, tax rules, and integration.",
  },
  {
    id: 1,
    x: 335,
    y: 55,
    w: 235,
    label: "Payment provider selection unresolved",
    tone: "amber",
    rationale: "Depends on accepted payment methods (cards, Apple Pay, subscriptions).",
  },
  {
    id: 2,
    x: 335,
    y: 245,
    w: 225,
    label: "Currency & tax rules undefined",
    tone: "amber",
    rationale: "Depends on supported regions and checkout flow.",
  },
  {
    id: 3,
    x: 650,
    y: 150,
    w: 230,
    label: "Integration approach undecided",
    tone: "lavender",
    rationale: "Constrained by both provider SDK and tax calculation model.",
  },
  {
    id: 4,
    x: 955,
    y: 150,
    w: 225,
    label: "Testing requirements incomplete",
    tone: "teal",
    rationale: "Sandbox test cases cannot be written until integration is settled.",
  },
];

const EDGES: [number, number][] = [
  [0, 1],
  [0, 2],
  [1, 3],
  [2, 3],
  [3, 4],
];

const TONE: Record<string, string> = {
  coral: "var(--coral)",
  amber: "var(--amber)",
  lavender: "var(--lavender)",
  teal: "var(--teal)",
};

export function ChapterDependencies() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-100px" });
  const [activeNode, setActiveNode] = useState<number>(0);

  const related = new Set<number>([activeNode]);
  for (const [a, b] of EDGES) {
    if (a === activeNode) related.add(b);
    if (b === activeNode) related.add(a);
  }

  return (
    <Chapter
      n="03"
      kicker="Understanding dependencies"
      title={
        <>
          One unresolved decision rarely stays one decision. It{" "}
          <em className="italic text-lavender">propagates</em>.
        </>
      }
      tone="text-lavender"
    >
      <div
        ref={ref}
        className="rounded-xl border border-rule bg-surface p-5 shadow-[var(--shadow-sm)] md:p-6"
      >
        <div className="mb-4 flex flex-wrap items-center gap-4 text-[0.625rem] font-bold uppercase tracking-[0.14em] text-ink-4">
          <span className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 bg-coral" />
            mentioned, unresolved
          </span>
          <span className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 bg-teal" />
            downstream impact
          </span>
          <span className="ml-auto normal-case tracking-normal text-ink-3">
            click any node to trace its impact
          </span>
        </div>

        {/* Mobile interactive stacked dependency flow */}
        <div className="space-y-2.5 md:hidden">
          {NODES.map((n, idx) => {
            const isActive = activeNode === n.id;
            const isConnected = EDGES.some(
              ([a, b]) => (a === activeNode && b === n.id) || (b === activeNode && a === n.id),
            );
            return (
              <div key={n.id} className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => setActiveNode(n.id)}
                  className={`w-full rounded-xl border p-3.5 text-left transition-all ${
                    isActive
                      ? "border-ink bg-surface-2 shadow-[var(--shadow-sm)]"
                      : isConnected
                        ? "border-teal/50 bg-bg"
                        : "border-rule bg-bg/70 opacity-75"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-xs font-semibold text-ink">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: TONE[n.tone] }}
                      />
                      {n.label}
                    </span>
                    <span className="mono text-[0.625rem] text-ink-4">
                      0{idx + 1}
                    </span>
                  </div>
                  {(isActive || isConnected) && (
                    <p className="mt-1.5 text-xs leading-relaxed text-ink-3">
                      {n.rationale}
                    </p>
                  )}
                </button>
                {idx < NODES.length - 1 && (
                  <div className="flex justify-center text-xs text-ink-4" aria-hidden>
                    ↓
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="hidden overflow-x-auto md:block">
          <svg
            viewBox="0 0 1230 335"
            className="h-auto w-full min-w-[820px]"
            role="img"
            aria-label="Interactive dependency graph showing how payment method uncertainty propagates downstream"
          >
            <defs>
              <marker
                id="ar"
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M0 0 10 5 0 10z" fill="var(--rule-strong)" />
              </marker>
            </defs>

            {EDGES.map(([a, b], i) => {
              const A = NODES[a];
              const B = NODES[b];
              const x1 = A.x + A.w;
              const y1 = A.y + 29;
              const x2 = B.x;
              const y2 = B.y + 29;
              const mx = (x1 + x2) / 2;
              const isHot = a === activeNode || b === activeNode;
              return (
                <motion.path
                  key={i}
                  d={`M${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`}
                  fill="none"
                  stroke={isHot ? "var(--teal)" : "var(--rule-strong)"}
                  strokeWidth={isHot ? 2.2 : 1.4}
                  strokeOpacity={isHot ? 1 : 0.35}
                  markerEnd="url(#ar)"
                  initial={{ pathLength: 0, opacity: 0 }}
                  animate={inView ? { pathLength: 1, opacity: 1 } : {}}
                  transition={{ duration: 0.7, delay: 0.4 + i * 0.14 }}
                />
              );
            })}

            {NODES.map((n, i) => {
              const isSelected = activeNode === n.id;
              const isDim = !related.has(n.id);
              return (
                <motion.g
                  key={n.label}
                  initial={{ opacity: 0, y: 12 }}
                  animate={
                    inView
                      ? { opacity: isDim ? 0.4 : 1, y: 0 }
                      : {}
                  }
                  transition={{ duration: 0.45, delay: i * 0.1 }}
                  onClick={() => setActiveNode(n.id)}
                  style={{ cursor: "pointer" }}
                >
                  <rect
                    x={n.x}
                    y={n.y}
                    width={n.w}
                    height={58}
                    rx={6}
                    fill="var(--bg)"
                    stroke={isSelected ? "var(--teal)" : TONE[n.tone]}
                    strokeWidth={isSelected ? 2.4 : 1.5}
                  />
                  <rect
                    x={n.x}
                    y={n.y}
                    width={5}
                    height={58}
                    rx={2}
                    fill={TONE[n.tone]}
                  />
                  <foreignObject x={n.x + 14} y={n.y + 10} width={n.w - 26} height={42}>
                    <div
                      style={{
                        fontFamily: "var(--font-sans)",
                        fontSize: "12px",
                        lineHeight: 1.35,
                        color: "var(--ink)",
                        fontWeight: 600,
                      }}
                    >
                      {n.label}
                    </div>
                  </foreignObject>
                </motion.g>
              );
            })}
          </svg>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-rule pt-4 text-sm text-ink-3">
          <div>
            <span className="label mr-2 text-teal">Selected node:</span>
            <span className="text-ink-2">{NODES[activeNode].rationale}</span>
          </div>
          <span className="mono text-xs text-ink-4">
            edges are auditable, never invented
          </span>
        </div>
      </div>
    </Chapter>
  );
}

/* ================================================================
   04 — Protecting project scope (ScopeGuard comparison)
   ================================================================ */

const DELTAS = [
  {
    state: "included",
    mark: "=",
    text: "Checkout with card payment",
    detail: "Already in the approved baseline as requirement R-04.",
  },
  {
    state: "modified",
    mark: "~",
    text: "“Also add Apple Pay and a subscription option”",
    detail: "R-04 exists, but the approved wording no longer covers this.",
  },
  {
    state: "new",
    mark: "+",
    text: "Customer accounts with order history",
    detail: "Nothing in the baseline accounts for this work.",
  },
  {
    state: "unclear",
    mark: "?",
    text: "“Make the whole thing feel more premium”",
    detail: "Too vague to classify. Ask before you estimate.",
  },
];

const DELTA_STYLE: Record<string, { border: string; text: string; bg: string }> = {
  included: { border: "var(--teal)", text: "var(--teal)", bg: "var(--teal-soft)" },
  modified: { border: "var(--amber)", text: "var(--amber)", bg: "var(--amber-soft)" },
  new: { border: "var(--coral)", text: "var(--coral)", bg: "var(--coral-soft)" },
  unclear: {
    border: "var(--lavender)",
    text: "var(--lavender)",
    bg: "var(--lavender-soft)",
  },
};

const STATE_LABEL: Record<string, string> = {
  included: "Already included",
  modified: "Modification to existing scope",
  new: "Potential new scope",
  unclear: "Needs clarification",
};

export function ChapterScope() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-80px" });

  return (
    <Chapter
      n="04"
      kicker="Protecting project scope"
      title={
        <>
          Six weeks later, one sentence arrives. ScopeGuard tells you exactly
          what it <em className="italic text-amber">touches</em>.
        </>
      }
      tone="text-amber"
      surface
    >
      <div ref={ref} className="grid gap-6 lg:grid-cols-[0.36fr_0.64fr]">
        <div className="rounded-xl border border-rule bg-bg p-6 shadow-[var(--shadow-sm)]">
          <div className="label text-ink-4">Approved baseline</div>
          <div className="mt-2 font-display text-2xl text-ink">v1 · Locked</div>
          <ul className="mt-4 space-y-2 text-sm text-ink-3">
            <li className="flex gap-2">
              <span className="text-teal">✓</span> Requirements confirmed
            </li>
            <li className="flex gap-2">
              <span className="text-teal">✓</span> 6 deliverables agreed
            </li>
            <li className="flex gap-2">
              <span className="text-teal">✓</span> Acceptance criteria signed
            </li>
          </ul>
          <div className="mt-6 border-t border-rule pt-4">
            <div className="label text-coral">New client message</div>
            <p className="mt-2 font-mono text-xs leading-relaxed text-ink-2">
              “Hi — can we also add Apple Pay, subscriptions, and customer
              accounts with order history? And make the whole thing feel more
              premium.”
            </p>
          </div>
        </div>

        <div className="space-y-3">
          {DELTAS.map((d, i) => {
            const s = DELTA_STYLE[d.state];
            return (
              <motion.div
                key={d.text}
                initial={{ opacity: 0, x: -16 }}
                animate={inView ? { opacity: 1, x: 0 } : {}}
                transition={{ duration: 0.48, delay: i * 0.12 }}
                className="flex items-start gap-4 rounded-lg border border-rule bg-bg p-4 md:p-5"
                style={{ borderLeftWidth: "4px", borderLeftColor: s.border }}
              >
                <span
                  className="mono mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded text-sm font-bold"
                  style={{ background: s.bg, color: s.text }}
                  aria-hidden
                >
                  {d.mark}
                </span>
                <div className="min-w-0">
                  <div
                    className="text-[0.625rem] font-bold uppercase tracking-[0.14em]"
                    style={{ color: s.text }}
                  >
                    {STATE_LABEL[d.state]}
                  </div>
                  <div className="mt-1 font-display text-base leading-snug text-ink">
                    {d.text}
                  </div>
                  <div className="mt-1 text-sm text-ink-3">{d.detail}</div>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </Chapter>
  );
}

/* ================================================================
   05 — The finished brief (Convergence + horizon landscape)
   ================================================================ */

const PIPELINE = [
  { k: "Conversation", v: "Preserved" },
  { k: "Evidence", v: "Traced" },
  { k: "Decisions", v: "Ordered" },
  { k: "Approved brief", v: "Versioned" },
  { k: "Protected scope", v: "Guarded" },
];

export function ChapterResult() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-80px" });

  return (
    <Chapter
      n="05"
      kicker="The finished brief"
      title={
        <>
          Nothing is assumed. Everything is{" "}
          <em className="italic text-teal">accountable</em>.
        </>
      }
      tone="text-teal"
    >
      <div ref={ref} className="space-y-8">
        <div className="grid gap-px overflow-hidden rounded-xl border border-rule bg-rule sm:grid-cols-2 lg:grid-cols-5">
          {PIPELINE.map((p, i) => (
            <motion.div
              key={p.k}
              initial={{ opacity: 0, y: 18 }}
              animate={inView ? { opacity: 1, y: 0 } : {}}
              transition={{ duration: 0.5, delay: i * 0.1 }}
              className="relative bg-bg p-5"
            >
              <div className="mono text-[0.625rem] text-ink-4">
                {String(i + 1).padStart(2, "0")}
              </div>
              <div className="mt-3 font-display text-lg leading-tight text-ink">
                {p.k}
              </div>
              <div className="mt-2 text-[0.6875rem] font-bold uppercase tracking-[0.14em] text-teal">
                {p.v}
              </div>
            </motion.div>
          ))}
        </div>

        {/* Converged brief plate framed by subtle horizon hills */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={inView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.7, delay: 0.35 }}
          className="relative overflow-hidden rounded-2xl border border-rule bg-surface p-6 md:p-8"
        >
          <svg
            aria-hidden
            viewBox="0 0 1200 180"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-28 w-full opacity-45"
          >
            <path
              d="M0 110 C 260 40, 560 150, 860 70 C 1020 30, 1120 80, 1200 55 L 1200 180 L 0 180 Z"
              fill="var(--hill-1)"
            />
            <path
              d="M0 135 C 320 175, 640 70, 960 125 C 1080 145, 1150 110, 1200 115 L 1200 180 L 0 180 Z"
              fill="var(--hill-2)"
            />
          </svg>

          <div className="relative z-10 grid gap-8 lg:grid-cols-[1.15fr_0.85fr] lg:items-center">
            <div>
              <div className="label text-teal">Baseline v1 · Approved</div>
              <h3 className="mt-2 font-display text-2xl text-ink md:text-3xl">
                Acme Storefront — Project Brief
              </h3>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-ink-2">
                The output is not a prettier document. It is a record you can
                point to in the difficult conversation — and a boundary that
                tells you, before you say yes, whether a new request crosses it.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              {[
                ["Confirmed scope", "8 verified spans", "text-teal"],
                ["Open questions", "3 client-assigned", "text-amber"],
                ["Deliverables", "6 with criteria", "text-lavender"],
                ["Export formats", "Markdown & PDF", "text-ink"],
              ].map(([k, v, tone]) => (
                <div
                  key={k}
                  className="rounded-lg border border-rule bg-bg/95 p-3.5 backdrop-blur-sm"
                >
                  <div className="label text-ink-4">{k}</div>
                  <div className={`mt-1.5 font-display text-base ${tone}`}>{v}</div>
                </div>
              ))}
            </div>
          </div>
        </motion.div>
      </div>
    </Chapter>
  );
}
