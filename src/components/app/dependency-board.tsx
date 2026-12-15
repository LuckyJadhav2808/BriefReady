"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, GitFork } from "lucide-react";
import { Badge } from "@/components/ui";

export interface DependencyNodeItem {
  id: string;
  label: string;
  detail: string;
  priority: string;
  origin: string;
  categoryLabel: string;
  col: number;
  inDegree: number;
  outDegree: number;
}

export interface DependencyEdgeItem {
  id: string;
  fromId: string;
  toId: string;
  origin: string;
  rationale: string;
}

interface ComputedLine {
  id: string;
  fromId: string;
  toId: string;
  origin: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

const PRIORITY_BORDER: Record<string, string> = {
  critical: "border-l-coral",
  high: "border-l-amber",
  medium: "border-l-lavender",
  low: "border-l-rule-strong",
};

const PRIORITY_TONE = {
  critical: "coral",
  high: "amber",
  medium: "lavender",
  low: "neutral",
} as const;

export function DependencyBoard({
  nodes,
  edges,
  selectedId,
  filteredIds,
  onSelect,
}: {
  nodes: DependencyNodeItem[];
  edges: DependencyEdgeItem[];
  selectedId: string | null;
  filteredIds: Set<string>;
  onSelect: (id: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const nodeRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [lines, setLines] = useState<ComputedLine[]>([]);
  const [size, setSize] = useState({ w: 0, h: 0 });

  const activeId = hoveredId ?? selectedId;

  const relatedIds = useMemo(() => {
    const set = new Set<string>();
    if (!activeId) return set;
    set.add(activeId);
    for (const e of edges) {
      if (e.fromId === activeId) set.add(e.toId);
      if (e.toId === activeId) set.add(e.fromId);
    }
    return set;
  }, [activeId, edges]);

  // Group nodes by stage column
  const columns = useMemo(() => {
    const map = new Map<number, DependencyNodeItem[]>();
    for (const n of nodes) {
      const list = map.get(n.col) ?? [];
      list.push(n);
      map.set(n.col, list);
    }
    return [...map.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([col, items]) => ({
        col,
        title:
          col === 0
            ? "Root Blockers"
            : col === 1
              ? "Downstream Decisions"
              : `Dependent Stage ${col + 1}`,
        items: [...items].sort((a, b) => b.outDegree - a.outDegree),
      }));
  }, [nodes]);

  const measureEdges = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;
    const cRect = container.getBoundingClientRect();
    setSize({ w: cRect.width, h: cRect.height });

    const next: ComputedLine[] = [];
    for (const e of edges) {
      const fromEl = nodeRefs.current.get(e.fromId);
      const toEl = nodeRefs.current.get(e.toId);
      if (!fromEl || !toEl) continue;
      const a = fromEl.getBoundingClientRect();
      const b = toEl.getBoundingClientRect();
      next.push({
        id: e.id,
        fromId: e.fromId,
        toId: e.toId,
        origin: e.origin,
        x1: a.right - cRect.left,
        y1: a.top + a.height / 2 - cRect.top,
        x2: b.left - cRect.left,
        y2: b.top + b.height / 2 - cRect.top,
      });
    }
    setLines(next);
  }, [edges]);

  useEffect(() => {
    const raf = requestAnimationFrame(measureEdges);
    const el = containerRef.current;
    if (!el) return () => cancelAnimationFrame(raf);

    const ro = new ResizeObserver(() => measureEdges());
    ro.observe(el);
    window.addEventListener("resize", measureEdges);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("resize", measureEdges);
    };
  }, [measureEdges, columns, filteredIds]);

  const setNodeRef = (id: string) => (el: HTMLButtonElement | null) => {
    if (el) nodeRefs.current.set(id, el);
    else nodeRefs.current.delete(id);
  };

  return (
    <div className="rounded-2xl border border-rule bg-surface p-4 shadow-[var(--shadow-sm)] sm:p-5">
      {/* Legend & Quick Guidance Bar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-rule pb-3 text-xs text-ink-3">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-amber" />
            In source (unclear)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-coral" />
            Inferred gap (missing)
          </span>
          <span className="hidden items-center gap-1.5 sm:inline-flex">
            <ArrowRight className="h-3.5 w-3.5 text-teal" />
            Hover or click any card to trace its path
          </span>
        </div>
        <span className="mono text-[0.6875rem] text-ink-4">
          {edges.length} dependency {edges.length === 1 ? "link" : "links"}
        </span>
      </div>

      {/* Stage Columns + Live SVG Bezier Overlay */}
      <div ref={containerRef} className="relative isolate">
        {size.w > 0 && size.h > 0 && (
          <svg
            aria-hidden
            width={size.w}
            height={size.h}
            className="pointer-events-none absolute inset-0 z-0 hidden lg:block"
          >
            <defs>
              <marker
                id="db-arrow"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="5.5"
                markerHeight="5.5"
                orient="auto-start-reverse"
              >
                <path d="M0 0 10 5 0 10z" fill="var(--rule-strong)" />
              </marker>
              <marker
                id="db-arrow-active"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M0 0 10 5 0 10z" fill="var(--teal)" />
              </marker>
            </defs>
            {lines.map((l) => {
              const isHighlighted =
                activeId !== null && (l.fromId === activeId || l.toId === activeId);
              const matchesFilter =
                filteredIds.has(l.fromId) || filteredIds.has(l.toId);
              const opacity = !matchesFilter
                ? 0.08
                : activeId
                  ? isHighlighted
                    ? 1
                    : 0.14
                  : 0.65;
              const mx = (l.x1 + l.x2) / 2;
              return (
                <path
                  key={l.id}
                  d={`M${l.x1} ${l.y1} C ${mx} ${l.y1}, ${mx} ${l.y2}, ${l.x2} ${l.y2}`}
                  fill="none"
                  stroke={isHighlighted ? "var(--teal)" : "var(--rule-strong)"}
                  strokeWidth={isHighlighted ? 2.4 : 1.5}
                  strokeDasharray={l.origin === "inferred" ? "5 4" : undefined}
                  opacity={opacity}
                  markerEnd={isHighlighted ? "url(#db-arrow-active)" : "url(#db-arrow)"}
                  className="transition-opacity duration-150"
                />
              );
            })}
          </svg>
        )}

        <div className="relative z-[1] grid grid-cols-1 gap-6 lg:grid-flow-col lg:auto-cols-fr lg:gap-12">
          {columns.map((col, idx) => (
            <div key={col.col} className="min-w-0 space-y-3">
              <div className="flex items-center justify-between gap-2 rounded-xl bg-bg/90 px-3 py-2 border border-rule/80">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="mono flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-surface-2 text-[0.6875rem] font-bold text-ink-3">
                    {idx + 1}
                  </span>
                  <span className="truncate text-xs font-semibold text-ink">
                    {col.title}
                  </span>
                </div>
                <span className="mono text-[0.6875rem] text-ink-4">
                  {col.items.length}
                </span>
              </div>

              <div className="space-y-3">
                {col.items.map((n) => {
                  const isSelected = selectedId === n.id;
                  const isHovered = hoveredId === n.id;
                  const matches = filteredIds.has(n.id);
                  const dimmed =
                    !matches || (activeId !== null && !relatedIds.has(n.id));
                  const borderAccent =
                    PRIORITY_BORDER[n.priority] ?? "border-l-rule-strong";

                  return (
                    <button
                      key={n.id}
                      ref={setNodeRef(n.id)}
                      type="button"
                      onClick={() => onSelect(n.id)}
                      onMouseEnter={() => setHoveredId(n.id)}
                      onMouseLeave={() => setHoveredId(null)}
                      onFocus={() => setHoveredId(n.id)}
                      onBlur={() => setHoveredId(null)}
                      className={`group w-full rounded-xl border border-l-4 ${borderAccent} p-3.5 text-left transition-all ${
                        isSelected
                          ? "border-teal bg-teal-soft/35 ring-2 ring-teal/30 shadow-[var(--shadow-md)]"
                          : isHovered
                            ? "border-ink-4 bg-surface-2/60 shadow-[var(--shadow-sm)]"
                            : "border-rule bg-bg hover:border-ink-4"
                      } ${dimmed ? "opacity-35" : "opacity-100"}`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5">
                          <Badge
                            tone={
                              PRIORITY_TONE[n.priority as keyof typeof PRIORITY_TONE] ??
                              "neutral"
                            }
                          >
                            {n.priority}
                          </Badge>
                          <span className="text-[0.6875rem] font-medium text-ink-4">
                            {n.origin === "verified" ? "In source" : "Gap"}
                          </span>
                        </div>
                        {(n.outDegree > 0 || n.inDegree > 0) && (
                          <span className="mono inline-flex items-center gap-1 text-[0.6875rem] text-ink-3">
                            <GitFork className="h-3 w-3 text-teal" />
                            {n.outDegree > 0 ? `blocks ${n.outDegree}` : `needs ${n.inDegree}`}
                          </span>
                        )}
                      </div>

                      <div className="mt-2 line-clamp-2 text-sm font-semibold leading-snug text-ink">
                        {n.label}
                      </div>

                      <div className="mt-1.5 flex items-center justify-between gap-2 text-[0.6875rem] text-ink-4">
                        <span className="truncate">{n.categoryLabel}</span>
                        <span className="shrink-0 font-medium text-teal opacity-0 transition-opacity group-hover:opacity-100">
                          Inspect →
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
