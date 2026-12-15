"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  Crosshair,
  GitFork,
  HelpCircle,
  LayoutGrid,
  List,
  Maximize2,
  MessageSquarePlus,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Trash2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { api, ClientApiError } from "@/lib/client";
import {
  Badge,
  Button,
  EmptyState,
  InfoTooltip,
  Spinner,
  inputClass,
  useToast,
} from "@/components/ui";
import { useGraph } from "@/lib/use-project";

const NODE_W = 264;
const NODE_H = 92;
const COL_GAP = 340;
const ROW_GAP = 128;
const PAD = 48;

const TONE: Record<string, { stroke: string; fill: string; text: string }> = {
  critical: { stroke: "var(--coral)", fill: "var(--coral-soft)", text: "var(--coral)" },
  high: { stroke: "var(--amber)", fill: "var(--amber-soft)", text: "var(--amber)" },
  medium: { stroke: "var(--lavender)", fill: "var(--lavender-soft)", text: "var(--lavender)" },
  low: { stroke: "var(--rule-strong)", fill: "var(--surface-2)", text: "var(--ink-3)" },
};

const PRIORITY_TONE = {
  critical: "coral",
  high: "amber",
  medium: "lavender",
  low: "neutral",
} as const;

type OriginFilter = "all" | "verified" | "inferred";
type PriorityFilter = "all" | "critical" | "high" | "medium" | "low";
type ViewMode = "canvas" | "list";

export default function GraphPage() {
  const { id } = useParams<{ id: string }>();
  const { data, loading, error, reload } = useGraph(id);
  const { node: toastNode, ok, error: fail } = useToast();

  const wrapRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ x: 0, y: 0, k: 1 });
  const [selected, setSelected] = useState<string | null>(null);
  const [originFilter, setOriginFilter] = useState<OriginFilter>("all");
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>("all");
  const [query, setQuery] = useState("");
  const [viewMode, setViewMode] = useState<ViewMode>("canvas");
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [answerDraft, setAnswerDraft] = useState("");
  const [questionDraft, setQuestionDraft] = useState("");
  const [linkTargetId, setLinkTargetId] = useState("");
  const [linkDirection, setLinkDirection] = useState<"blocks" | "blocked_by">("blocks");
  const [linkRationale, setLinkRationale] = useState("");
  const dragStart = useRef({ px: 0, py: 0, x: 0, y: 0 });

  const positions = useMemo(() => {
    const map = new Map<string, { x: number; y: number }>();
    if (!data) return map;
    const byCol = new Map<number, number>();
    for (const n of data.nodes) {
      const rowInCol = byCol.get(n.col) ?? 0;
      byCol.set(n.col, rowInCol + 1);
      map.set(n.id, {
        x: PAD + n.col * COL_GAP,
        y: PAD + rowInCol * ROW_GAP,
      });
    }
    return map;
  }, [data]);

  const bounds = useMemo(() => {
    let w = 800;
    let h = 480;
    for (const p of positions.values()) {
      w = Math.max(w, p.x + NODE_W + PAD);
      h = Math.max(h, p.y + NODE_H + PAD);
    }
    return { w, h };
  }, [positions]);

  const fit = useCallback(() => {
    const el = wrapRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const k = Math.min(rect.width / bounds.w, rect.height / bounds.h, 1.05);
    setView({ k: Math.max(k, 0.25), x: 0, y: 0 });
  }, [bounds]);

  const focusNode = useCallback(
    (nodeId: string) => {
      setSelected(nodeId);
      const p = positions.get(nodeId);
      const el = wrapRef.current;
      if (!p || !el) return;
      const rect = el.getBoundingClientRect();
      const k = Math.max(view.k, 0.9);
      const cx = p.x + NODE_W / 2;
      const cy = p.y + NODE_H / 2;
      setView({
        k,
        x: rect.width / 2 - cx * k,
        y: rect.height / 2 - cy * k,
      });
    },
    [positions, view.k],
  );

  useEffect(() => {
    if (data && data.nodes.length) fit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const onWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    setView((v) => {
      const k = Math.min(2.2, Math.max(0.2, v.k * (e.deltaY > 0 ? 0.92 : 1.08)));
      return { ...v, k };
    });
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest("[data-node]")) return;
    setDragging(true);
    dragStart.current = { px: e.clientX, py: e.clientY, x: view.x, y: view.y };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragging) return;
    setView((v) => ({
      ...v,
      x: dragStart.current.x + (e.clientX - dragStart.current.px),
      y: dragStart.current.y + (e.clientY - dragStart.current.py),
    }));
  };
  const endDrag = () => setDragging(false);

  const reanalyze = async () => {
    setBusy(true);
    try {
      await api(`/api/projects/${id}/analyze`, { method: "POST", json: {} });
      await reload();
      ok("Dependency graph refreshed.");
    } catch (e) {
      fail(e instanceof ClientApiError ? e.message : "Could not refresh graph.");
    } finally {
      setBusy(false);
    }
  };

  const confirmRequirement = async (reqId: string) => {
    setBusy(true);
    try {
      await api(`/api/projects/${id}/requirements/${reqId}`, {
        method: "PATCH",
        json: { classification: "confirmed" },
      });
      setSelected(null);
      await reload();
      ok("Requirement confirmed and blocker cleared from graph.");
    } catch (e) {
      fail(e instanceof ClientApiError ? e.message : "Could not confirm requirement.");
    } finally {
      setBusy(false);
    }
  };

  const addEdge = async (currentId: string) => {
    if (!linkTargetId || linkTargetId === currentId) return;
    setBusy(true);
    try {
      const fromId = linkDirection === "blocks" ? currentId : linkTargetId;
      const toId = linkDirection === "blocks" ? linkTargetId : currentId;
      await api(`/api/projects/${id}/graph`, {
        method: "POST",
        json: {
          fromId,
          toId,
          rationale: linkRationale.trim() || "Added manually in dependency map.",
        },
      });
      setLinkTargetId("");
      setLinkRationale("");
      await reload();
      ok("Dependency link added.");
    } catch (e) {
      fail(e instanceof ClientApiError ? e.message : "Could not add dependency link.");
    } finally {
      setBusy(false);
    }
  };

  const deleteEdge = async (edgeId: string) => {
    setBusy(true);
    try {
      await api(`/api/projects/${id}/graph?edgeId=${encodeURIComponent(edgeId)}`, {
        method: "DELETE",
      });
      await reload();
      ok("Dependency link removed.");
    } catch (e) {
      fail(e instanceof ClientApiError ? e.message : "Could not remove dependency link.");
    } finally {
      setBusy(false);
    }
  };

  const submitAnswer = async (qid: string) => {
    const trimmed = answerDraft.trim();
    if (!trimmed) return;
    setBusy(true);
    try {
      await api(`/api/projects/${id}/questions/${qid}`, {
        method: "PATCH",
        json: { status: "answered", answer: trimmed, answeredOrigin: "client" },
      });
      setAnswerDraft("");
      await reload();
      ok("Answer recorded.");
    } catch (e) {
      fail(e instanceof ClientApiError ? e.message : "Could not save answer.");
    } finally {
      setBusy(false);
    }
  };

  const createLinkedQuestion = async (
    reqId: string | null,
    priority: string,
    label: string,
  ) => {
    const text = questionDraft.trim() || `Clarify: ${label}`;
    if (text.length < 4) return;
    setBusy(true);
    try {
      await api(`/api/projects/${id}/questions`, {
        method: "POST",
        json: {
          question: text,
          priority:
            priority === "critical" ||
            priority === "high" ||
            priority === "medium" ||
            priority === "low"
              ? priority
              : "high",
          requirementId: reqId,
        },
      });
      setQuestionDraft("");
      await reload();
      ok("Clarification question added.");
    } catch (e) {
      fail(e instanceof ClientApiError ? e.message : "Could not add question.");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-3 py-16 text-ink-3">
        <Spinner /> Building the dependency map…
      </div>
    );
  }
  if (error || !data) {
    return <EmptyState title="Could not load dependencies" body={error ?? ""} code="ERR" />;
  }

  const verifiedCount = data.nodes.filter((n) => n.origin === "verified").length;
  const inferredCount = data.nodes.filter((n) => n.origin !== "verified").length;
  const rootBlockers = [...data.nodes]
    .sort((a, b) => b.outDegree - a.outDegree)
    .slice(0, 3);

  const nodeMatchesFilter = (n: (typeof data.nodes)[number]) => {
    if (originFilter === "verified" && n.origin !== "verified") return false;
    if (originFilter === "inferred" && n.origin === "verified") return false;
    if (priorityFilter !== "all" && n.priority !== priorityFilter) return false;
    if (!query.trim()) return true;
    const s = query.toLowerCase();
    return (
      n.label.toLowerCase().includes(s) ||
      n.detail.toLowerCase().includes(s) ||
      n.categoryLabel.toLowerCase().includes(s)
    );
  };

  const filteredNodes = data.nodes.filter(nodeMatchesFilter);
  const filteredIds = new Set(filteredNodes.map((n) => n.id));

  const sel = data.nodes.find((n) => n.id === selected) ?? null;
  const relatedNodeIds = new Set<string>();
  if (sel) {
    for (const e of data.edges) {
      if (e.fromId === sel.id) relatedNodeIds.add(e.toId);
      if (e.toId === sel.id) relatedNodeIds.add(e.fromId);
    }
  }

  const nodeMap = new Map(data.nodes.map((n) => [n.id, n]));

  return (
    <div className="space-y-6">
      {toastNode}

      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-rule pb-5">
        <div>
          <div className="flex items-center gap-2">
            <span className="label text-ink-4">Dependency map</span>
            <InfoTooltip label="Left-to-right directed graph showing which unresolved client decisions block downstream features. Resolve or ask questions directly from the inspector below.">
              <button
                type="button"
                aria-label="How the dependency map works"
                className="inline-flex h-5 w-5 items-center justify-center rounded-full text-ink-4 hover:bg-surface-2 hover:text-ink"
              >
                <HelpCircle className="h-3.5 w-3.5" />
              </button>
            </InfoTooltip>
          </div>
          <h1 className="mt-2 font-display text-[clamp(1.75rem,3.4vw,2.5rem)] font-semibold leading-[1.05] tracking-[-0.02em]">
            {data.totalUnresolved} unresolved decision{data.totalUnresolved === 1 ? "" : "s"}
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-ink-3">
            Trace root blockers, focus any decision node, and record client answers or
            confirm requirements right from the inspector.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <div className="inline-flex rounded-full border border-rule bg-surface p-1">
            <button
              type="button"
              onClick={() => setViewMode("canvas")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                viewMode === "canvas" ? "bg-ink text-bg" : "text-ink-3 hover:text-ink"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Graph
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                viewMode === "list" ? "bg-ink text-bg" : "text-ink-3 hover:text-ink"
              }`}
            >
              <List className="h-3.5 w-3.5" />
              Blocker List
            </button>
          </div>
          <Button variant="outline" onClick={() => void reanalyze()} disabled={busy}>
            <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />
            Refresh map
          </Button>
          <Link href={`/app/projects/${id}/questions`}>
            <Button>
              Open Questions <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>
      </div>

      {data.nodes.length === 0 ? (
        <EmptyState
          title="No unresolved dependencies"
          body="Every requirement in this project is confirmed, so there are no open blockers to map. Reclassify an item in Requirements if something still needs clarity."
          code="00"
          action={
            <Link href={`/app/projects/${id}/evidence`}>
              <Button variant="outline">Review Requirements</Button>
            </Link>
          }
        />
      ) : (
        <>
          {/* Interactive Origin Filter Cards */}
          <section className="grid gap-3 sm:grid-cols-3">
            {(
              [
                {
                  key: "all",
                  label: "All Decisions",
                  count: data.nodes.length,
                  sub: `${data.edges.length} dependency links`,
                  activeCls: "border-ink bg-surface shadow-[var(--shadow-sm)]",
                  badgeCls: "bg-surface-2 text-ink",
                },
                {
                  key: "verified",
                  label: "Mentioned in Source",
                  count: verifiedCount,
                  sub: "Ambiguous client wording",
                  activeCls: "border-amber bg-amber-soft/50 shadow-[var(--shadow-sm)]",
                  badgeCls: "bg-amber-soft text-amber",
                },
                {
                  key: "inferred",
                  label: "Inferred Gaps",
                  count: inferredCount,
                  sub: "Missing prerequisites",
                  activeCls: "border-coral bg-coral-soft/50 shadow-[var(--shadow-sm)]",
                  badgeCls: "bg-coral-soft text-coral",
                },
              ] as const
            ).map((card) => {
              const active = originFilter === card.key;
              return (
                <button
                  key={card.key}
                  type="button"
                  onClick={() =>
                    setOriginFilter(active && card.key !== "all" ? "all" : card.key)
                  }
                  className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition-all ${
                    active
                      ? card.activeCls
                      : "border-rule bg-surface hover:border-ink-4 hover:bg-surface-2/40"
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-ink-3">
                      {card.label}
                    </span>
                    <span
                      className={`rounded-lg px-2 py-0.5 font-mono text-xs font-semibold ${card.badgeCls}`}
                    >
                      {card.count}
                    </span>
                  </div>
                  <div className="mt-2.5 text-xs text-ink-4">{card.sub}</div>
                </button>
              );
            })}
          </section>

          {/* Search & Priority Filter Bar */}
          <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rule bg-surface p-2.5">
            <div className="relative flex min-w-[220px] flex-1 items-center">
              <Search className="pointer-events-none absolute left-3 h-4 w-4 text-ink-4" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Search dependency nodes"
                className="w-full rounded-xl bg-transparent py-2 pl-9 pr-3 text-sm text-ink placeholder:text-ink-4 focus:outline-none"
                placeholder="Search decision nodes, details, or categories…"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1 pr-1">
              <span className="mr-1 text-[0.6875rem] font-medium text-ink-4">Priority:</span>
              {(["all", "critical", "high", "medium", "low"] as PriorityFilter[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPriorityFilter(p)}
                  className={`rounded-lg px-2.5 py-1.5 text-[0.6875rem] font-semibold uppercase tracking-wider transition-colors ${
                    priorityFilter === p
                      ? "bg-ink text-bg"
                      : "text-ink-3 hover:bg-surface-2 hover:text-ink"
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          {viewMode === "canvas" ? (
            /* Primary Interactive Dot-Grid Graph Canvas */
            <div
              ref={wrapRef}
              className="relative h-[46vh] min-h-[320px] overflow-hidden rounded-2xl border border-rule bg-surface shadow-[var(--shadow-sm)] sm:h-[54vh] sm:min-h-[400px]"
              onWheel={onWheel}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              style={{
                cursor: dragging ? "grabbing" : "grab",
                touchAction: "none",
                backgroundImage: "radial-gradient(var(--rule-strong) 1px, transparent 1px)",
                backgroundSize: "22px 22px",
              }}
            >
              {/* Top-left Legend Pill */}
              <div className="pointer-events-none absolute left-3 top-3 z-10 flex flex-wrap items-center gap-3 rounded-xl border border-rule bg-surface/90 px-3 py-1.5 text-[0.6875rem] font-medium text-ink-3 shadow-[var(--shadow-sm)] backdrop-blur-sm">
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-amber" /> In source
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-coral" /> Inferred gap
                </span>
                <span className="flex items-center gap-1.5">
                  <svg width="16" height="8" aria-hidden>
                    <path
                      d="M0 4h16"
                      stroke="var(--rule-strong)"
                      strokeWidth="1.5"
                      strokeDasharray="3 2"
                    />
                  </svg>
                  Inferred link
                </span>
              </div>

              <svg
                className="h-full w-full select-none"
                viewBox={`0 0 ${bounds.w} ${bounds.h}`}
                style={{
                  transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})`,
                  transformOrigin: "0 0",
                }}
                role="img"
                aria-label="Decision dependency graph"
              >
                <defs>
                  <marker
                    id="g-ar"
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

                {data.edges.map((e) => {
                  const a = positions.get(e.fromId);
                  const b = positions.get(e.toId);
                  if (!a || !b) return null;
                  const active = sel && (e.fromId === sel.id || e.toId === sel.id);
                  const matchesBoth =
                    filteredIds.has(e.fromId) || filteredIds.has(e.toId);
                  const dim = (sel && !active) || !matchesBoth;
                  const x1 = a.x + NODE_W;
                  const y1 = a.y + NODE_H / 2;
                  const x2 = b.x;
                  const y2 = b.y + NODE_H / 2;
                  const mx = (x1 + x2) / 2;
                  return (
                    <g key={e.id} opacity={dim ? 0.14 : 1}>
                      <path
                        d={`M${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`}
                        fill="none"
                        stroke={active ? "var(--teal)" : "var(--rule-strong)"}
                        strokeWidth={active ? 2.4 : 1.5}
                        markerEnd="url(#g-ar)"
                        strokeDasharray={e.origin === "inferred" ? "6 4" : undefined}
                      />
                    </g>
                  );
                })}

                {data.nodes.map((n) => {
                  const p = positions.get(n.id);
                  if (!p) return null;
                  const tone = TONE[n.priority] ?? TONE.medium;
                  const isSel = selected === n.id;
                  const matches = filteredIds.has(n.id);
                  const dim = !matches || (sel && !isSel && !relatedNodeIds.has(n.id));
                  return (
                    <g
                      key={n.id}
                      data-node
                      transform={`translate(${p.x}, ${p.y})`}
                      opacity={dim ? 0.22 : 1}
                      onPointerUp={(ev) => {
                        ev.stopPropagation();
                        setSelected(isSel ? null : n.id);
                      }}
                      style={{ cursor: "pointer" }}
                    >
                      <rect
                        width={NODE_W}
                        height={NODE_H}
                        rx={18}
                        ry={18}
                        fill="var(--surface)"
                        stroke={isSel ? "var(--teal)" : tone.stroke}
                        strokeWidth={isSel ? 2.5 : 1.35}
                      />
                      <rect
                        x={0}
                        y={12}
                        width={5}
                        height={NODE_H - 24}
                        rx={2.5}
                        fill={tone.stroke}
                      />
                      <circle
                        cx={NODE_W - 18}
                        cy={18}
                        r={9}
                        fill={tone.fill}
                        stroke={tone.stroke}
                        strokeWidth={1}
                      />
                      <text
                        x={NODE_W - 18}
                        y={21.5}
                        textAnchor="middle"
                        fontFamily="var(--font-mono)"
                        fontSize="10"
                        fontWeight="700"
                        fill={tone.text}
                      >
                        {n.origin === "verified" ? "•" : "!"}
                      </text>
                      <text
                        x={16}
                        y={23}
                        fontFamily="var(--font-sans)"
                        fontSize="9.5"
                        fontWeight="700"
                        letterSpacing="0.8"
                        fill={tone.text}
                      >
                        {n.priority.toUpperCase()} · {n.origin === "verified" ? "IN SOURCE" : "GAP"}
                      </text>
                      {n.outDegree > 0 && (
                        <text
                          x={NODE_W - 34}
                          y={23}
                          textAnchor="end"
                          fontFamily="var(--font-mono)"
                          fontSize="9.5"
                          fontWeight="600"
                          fill="var(--ink-3)"
                        >
                          blocks {n.outDegree}
                        </text>
                      )}
                      <foreignObject x={16} y={32} width={NODE_W - 30} height={50}>
                        <div
                          style={{
                            fontFamily: "var(--font-sans)",
                            fontSize: "13px",
                            lineHeight: 1.32,
                            fontWeight: 600,
                            color: "var(--ink)",
                            overflow: "hidden",
                            display: "-webkit-box",
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: "vertical",
                          }}
                        >
                          {n.label}
                        </div>
                      </foreignObject>
                    </g>
                  );
                })}
              </svg>

              {/* Centered Floating Bottom Canvas Dock */}
              <div className="no-print absolute bottom-3 left-1/2 z-10 inline-flex -translate-x-1/2 items-center gap-1 rounded-full border border-rule bg-ink/95 px-2.5 py-1.5 text-bg shadow-[var(--shadow-lg)] backdrop-blur-md">
                <button
                  type="button"
                  onClick={() => setView((v) => ({ ...v, k: Math.min(2.2, v.k * 1.15) }))}
                  className="rounded-full p-1.5 text-bg/80 transition hover:bg-bg/15 hover:text-bg"
                  title="Zoom in"
                  aria-label="Zoom in"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setView((v) => ({ ...v, k: Math.max(0.25, v.k * 0.85) }))}
                  className="rounded-full p-1.5 text-bg/80 transition hover:bg-bg/15 hover:text-bg"
                  title="Zoom out"
                  aria-label="Zoom out"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <span className="mx-0.5 h-3.5 w-px bg-bg/20" />
                <button
                  type="button"
                  onClick={fit}
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[0.6875rem] font-semibold text-bg/90 transition hover:bg-bg/15 hover:text-bg"
                >
                  <Maximize2 className="h-3 w-3" />
                  <span>Fit</span>
                </button>
                <button
                  type="button"
                  onClick={() => setView({ x: 0, y: 0, k: 1 })}
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[0.6875rem] font-semibold text-bg/75 transition hover:bg-bg/15 hover:text-bg"
                  title="Reset zoom"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>100%</span>
                </button>
              </div>

              <div className="mono pointer-events-none absolute bottom-3 right-4 hidden rounded-lg bg-surface/85 px-2.5 py-1 text-[0.625rem] text-ink-3 backdrop-blur-sm sm:block">
                {Math.round(view.k * 100)}% · drag to pan · scroll to zoom
              </div>
            </div>
          ) : (
            /* Accessible Blocker List View */
            <div className="grid gap-3 md:grid-cols-2">
              {filteredNodes.length === 0 ? (
                <div className="md:col-span-2">
                  <EmptyState
                    title="No nodes match this filter"
                    body="Reset search or priority filters to see all unresolved decisions."
                    code="00"
                  />
                </div>
              ) : (
                [...filteredNodes]
                  .sort((a, b) => b.outDegree - a.outDegree)
                  .map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => setSelected(n.id)}
                      className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition-all ${
                        selected === n.id
                          ? "border-teal bg-teal-soft/30 shadow-[var(--shadow-sm)]"
                          : "border-rule bg-surface hover:border-ink-4"
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge
                            tone={
                              PRIORITY_TONE[n.priority as keyof typeof PRIORITY_TONE] ??
                              "neutral"
                            }
                          >
                            {n.priority}
                          </Badge>
                          <Badge tone={n.origin === "verified" ? "amber" : "coral"}>
                            {n.origin === "verified" ? "In source" : "Inferred gap"}
                          </Badge>
                        </div>
                        <span className="mono text-xs text-ink-3">
                          blocks {n.outDegree} · blocked by {n.inDegree}
                        </span>
                      </div>
                      <h2 className="mt-2.5 font-display text-base font-semibold text-ink">
                        {n.label}
                      </h2>
                      <p className="mt-1 line-clamp-2 text-xs text-ink-3">{n.detail}</p>
                    </button>
                  ))
              )}
            </div>
          )}

          {/* Inspector / Root Blockers Quick-Pick & Action Workbench */}
          <section className="rounded-2xl border border-rule bg-surface p-6 shadow-[var(--shadow-sm)]">
            {!sel ? (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule pb-3">
                  <div className="flex items-center gap-2">
                    <GitFork className="h-4 w-4 text-teal" />
                    <span className="label text-ink-3">
                      Suggested starting points (root blockers)
                    </span>
                  </div>
                  <span className="text-xs text-ink-4">
                    Click a card below or any node above to inspect &amp; resolve
                  </span>
                </div>
                <div className="mt-4 grid gap-3 md:grid-cols-3">
                  {rootBlockers.map((node) => (
                    <button
                      key={node.id}
                      type="button"
                      onClick={() => focusNode(node.id)}
                      className="rounded-xl border border-rule bg-bg p-4 text-left transition-all hover:border-teal hover:bg-surface-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Badge
                          tone={
                            PRIORITY_TONE[node.priority as keyof typeof PRIORITY_TONE] ??
                            "lavender"
                          }
                        >
                          {node.priority}
                        </Badge>
                        <span className="mono text-[0.625rem] text-ink-4">
                          blocks {node.outDegree}
                        </span>
                      </div>
                      <div className="mt-2.5 line-clamp-2 text-sm font-semibold text-ink">
                        {node.label}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule pb-3">
                  <div className="flex items-center gap-2">
                    <span className="label text-ink-4">Selected decision</span>
                    {viewMode === "canvas" && (
                      <button
                        type="button"
                        onClick={() => focusNode(sel.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-rule bg-surface-2 px-2 py-0.5 text-[0.6875rem] font-medium text-ink-2 hover:border-teal hover:text-teal"
                      >
                        <Crosshair className="h-3 w-3" />
                        Center
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelected(null)}
                    className="text-xs font-medium text-ink-3 hover:text-ink"
                  >
                    Clear selection
                  </button>
                </div>

                <div className="mt-4 grid gap-6 lg:grid-cols-3">
                  {/* Column 1: Decision Details + Requirement Action */}
                  <div className="space-y-3">
                    <div className="flex flex-wrap gap-2">
                      <Badge
                        tone={
                          PRIORITY_TONE[sel.priority as keyof typeof PRIORITY_TONE] ??
                          "lavender"
                        }
                      >
                        {sel.priority}
                      </Badge>
                      <Badge tone={sel.origin === "verified" ? "amber" : "coral"}>
                        {sel.origin === "verified" ? "In source" : "Inferred gap"}
                      </Badge>
                      <Badge tone="neutral">{sel.categoryLabel}</Badge>
                    </div>
                    <h2 className="font-display text-xl font-semibold leading-snug text-ink">
                      {sel.label}
                    </h2>
                    <p className="text-sm leading-relaxed text-ink-3">{sel.detail}</p>

                    {sel.requirement && (
                      <div className="flex flex-wrap gap-2 pt-2">
                        {sel.requirement.classification !== "confirmed" && (
                          <Button
                            disabled={busy}
                            onClick={() => void confirmRequirement(sel.requirement!.id)}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Confirm requirement
                          </Button>
                        )}
                        <Link href={`/app/projects/${id}/evidence?req=${sel.requirement.id}`}>
                          <Button variant="outline">View in Requirements</Button>
                        </Link>
                      </div>
                    )}
                  </div>

                  {/* Column 2: Full Upstream & Downstream Connections */}
                  <div className="space-y-3">
                    <div className="label text-ink-4">
                      Connections ({sel.inDegree} upstream · {sel.outDegree} downstream)
                    </div>
                    {data.edges.filter((e) => e.fromId === sel.id || e.toId === sel.id).length ===
                    0 ? (
                      <p className="text-xs text-ink-4">
                        Standalone decision — no direct dependency edges.
                      </p>
                    ) : (
                      <ul className="max-h-52 space-y-2 overflow-y-auto pr-1">
                        {data.edges
                          .filter((e) => e.fromId === sel.id || e.toId === sel.id)
                          .map((e) => {
                            const otherId = e.fromId === sel.id ? e.toId : e.fromId;
                            const other = nodeMap.get(otherId);
                            return (
                              <li
                                key={e.id}
                                className="flex items-start justify-between gap-2 rounded-xl border border-rule bg-bg p-3 text-xs leading-relaxed text-ink-2"
                              >
                                <div className="min-w-0 flex-1">
                                  {other && (
                                    <button
                                      type="button"
                                      onClick={() => focusNode(other.id)}
                                      className="mb-1 block text-left font-semibold text-teal hover:underline"
                                    >
                                      {e.fromId === sel.id ? "Blocks →" : "Blocked by ←"}{" "}
                                      {other.label}
                                    </button>
                                  )}
                                  <span className="text-ink-3">{e.rationale}</span>
                                </div>
                                <button
                                  type="button"
                                  disabled={busy}
                                  aria-label="Remove dependency link"
                                  title="Remove dependency link"
                                  onClick={() => void deleteEdge(e.id)}
                                  className="shrink-0 rounded-lg p-1 text-ink-4 hover:bg-coral-soft hover:text-coral disabled:opacity-40"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </li>
                            );
                          })}
                      </ul>
                    )}

                    {/* Manual Edge Composer */}
                    {data.nodes.length > 1 && (
                      <div className="rounded-xl border border-rule bg-surface-2/50 p-3 space-y-2">
                        <div className="text-[0.6875rem] font-semibold uppercase tracking-wider text-ink-3">
                          Add dependency link
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          <select
                            aria-label="Link direction"
                            value={linkDirection}
                            onChange={(e) =>
                              setLinkDirection(e.target.value as "blocks" | "blocked_by")
                            }
                            className="rounded-lg border border-rule bg-surface px-2 py-1 text-xs font-medium text-ink-2 focus:border-teal focus:outline-none"
                          >
                            <option value="blocks">Blocks →</option>
                            <option value="blocked_by">Blocked by ←</option>
                          </select>
                          <select
                            aria-label="Target decision node"
                            value={linkTargetId}
                            onChange={(e) => setLinkTargetId(e.target.value)}
                            className="min-w-0 flex-1 rounded-lg border border-rule bg-surface px-2 py-1 text-xs text-ink-2 focus:border-teal focus:outline-none"
                          >
                            <option value="">Select decision…</option>
                            {data.nodes
                              .filter((n) => n.id !== sel.id)
                              .map((n) => (
                                <option key={n.id} value={n.id}>
                                  {n.label}
                                </option>
                              ))}
                          </select>
                        </div>
                        <div className="flex gap-1.5">
                          <input
                            value={linkRationale}
                            onChange={(e) => setLinkRationale(e.target.value)}
                            placeholder="Reason (optional)…"
                            className={`${inputClass} flex-1 bg-surface py-1 text-xs`}
                          />
                          <Button
                            variant="outline"
                            disabled={busy || !linkTargetId}
                            onClick={() => void addEdge(sel.id)}
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Link
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Column 3: Inline Clarification Action */}
                  <div className="flex flex-col justify-between gap-4">
                    {sel.question ? (
                      <div className="rounded-xl border border-rule bg-surface-2/60 p-4 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="label text-ink-4">Linked question</span>
                          <Badge
                            tone={
                              sel.question.status === "answered"
                                ? "teal"
                                : sel.question.status === "dismissed"
                                  ? "neutral"
                                  : "amber"
                            }
                          >
                            {sel.question.status}
                          </Badge>
                        </div>
                        <p className="text-sm font-medium leading-relaxed text-ink">
                          “{sel.question.question}”
                        </p>
                        {sel.question.status === "answered" && sel.question.answer ? (
                          <div className="rounded-lg border border-teal/30 bg-teal-soft/50 p-2.5 text-xs text-ink">
                            <span className="font-semibold text-teal">Answer: </span>
                            {sel.question.answer}
                          </div>
                        ) : (
                          <div className="flex gap-2">
                            <input
                              value={answerDraft}
                              onChange={(e) => setAnswerDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  void submitAnswer(sel.question!.id);
                                }
                              }}
                              className={`${inputClass} flex-1 bg-surface text-xs`}
                              placeholder="Record client answer…"
                            />
                            <Button
                              disabled={busy || !answerDraft.trim()}
                              onClick={() => void submitAnswer(sel.question!.id)}
                            >
                              <Send className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="rounded-xl border border-dashed border-rule p-4 space-y-2.5">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-ink-2">
                          <MessageSquarePlus className="h-3.5 w-3.5 text-teal" />
                          Ask client about this blocker
                        </div>
                        <input
                          value={questionDraft}
                          onChange={(e) => setQuestionDraft(e.target.value)}
                          className={`${inputClass} bg-bg text-xs`}
                          placeholder={`Clarify: ${sel.label}`}
                        />
                        <Button
                          variant="outline"
                          disabled={busy}
                          onClick={() =>
                            void createLinkedQuestion(
                              sel.requirement?.id ?? null,
                              sel.priority,
                              sel.label,
                            )
                          }
                          className="w-full"
                        >
                          Add to Open Questions
                        </Button>
                      </div>
                    )}

                    <Link href={`/app/projects/${id}/questions`}>
                      <Button variant="outline" className="w-full">
                        View all Open Questions <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </Link>
                  </div>
                </div>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
