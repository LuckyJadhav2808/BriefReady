"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { parseAsString, parseAsStringLiteral, useQueryState } from "nuqs";
import { useDebounce } from "use-debounce";
import {
  CheckCircle2,
  ChevronRight,
  FileSearch,
  FolderKanban,
  Kanban,
  Layers,
  LayoutGrid,
  PieChart,
  Search,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { api, ClientApiError, DELIVERABLE_STATUS } from "@/lib/client";
import { Badge, useToast } from "@/components/ui";
import type { OverviewChartDatum } from "@/components/app/overview-chart";

const OverviewChart = dynamic(
  () => import("@/components/app/overview-chart").then((m) => m.OverviewChart),
  {
    ssr: false,
    loading: () => (
      <div className="mt-6 h-56 animate-pulse rounded-2xl border border-rule bg-surface-2/40" />
    ),
  },
);

const ProjectHealthChart = dynamic(
  () => import("@/components/app/overview-chart").then((m) => m.ProjectHealthChart),
  {
    ssr: false,
    loading: () => (
      <div className="mt-6 h-60 animate-pulse rounded-2xl border border-rule bg-surface-2/40" />
    ),
  },
);

const ChartEmptyState = dynamic(
  () => import("@/components/app/overview-chart").then((m) => m.ChartEmptyState),
  { ssr: false },
);

export interface OverviewProjectCard {
  id: string;
  name: string;
  client: string;
  status: string;
  updatedAt: string;
  reqCount: number;
  confirmed: number;
  unclear: number;
  missing: number;
  delCount: number;
  baselineVersion: number | null;
  excerpt: string;
}

export interface OverviewDeliverableCard {
  id: string;
  projectId: string;
  projectName: string;
  title: string;
  description: string;
  status: string;
  priority: string;
  criteriaTotal: number;
  criteriaDone: number;
}

const KANBAN_STATUSES = [
  "not_started",
  "in_progress",
  "needs_clarification",
  "completed",
] as const;

export function OverviewWorkspace({
  userName,
  projects,
  deliverables: initialDeliverables,
  stats,
  chartData,
}: {
  userName: string;
  projects: OverviewProjectCard[];
  deliverables: OverviewDeliverableCard[];
  stats: {
    projects: number;
    confirmed: number;
    unclear: number;
    missing: number;
    open: number;
    baselines: number;
  };
  chartData: OverviewChartDatum[];
}) {
  const router = useRouter();
  const { ok, error: fail } = useToast();

  const [view, setView] = useQueryState(
    "view",
    parseAsStringLiteral(["board", "projects", "analytics"]).withDefault("projects"),
  );
  const [statusFilter, setStatusFilter] = useQueryState(
    "status",
    parseAsString.withDefault("all"),
  );
  const [query, setQuery] = useQueryState("q", parseAsString.withDefault(""));
  const [debouncedQuery] = useDebounce(query, 180);

  const [items, setItems] = useState<OverviewDeliverableCard[]>(initialDeliverables);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropCol, setDropCol] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const totalDeliverables = items.length;
  const completedDeliverables = items.filter((d) => d.status === "completed").length;
  const completionPct = totalDeliverables
    ? Math.round((completedDeliverables / totalDeliverables) * 100)
    : 0;
  const totalReqs = stats.confirmed + stats.unclear + stats.missing;
  const clarityPct = totalReqs ? Math.round((stats.confirmed / totalReqs) * 100) : 0;

  const filteredProjects = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    return projects.filter((p) => {
      if (statusFilter !== "all" && p.status !== statusFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.client.toLowerCase().includes(q) ||
        p.excerpt.toLowerCase().includes(q)
      );
    });
  }, [projects, statusFilter, debouncedQuery]);

  const filteredDeliverables = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    return items.filter((d) => {
      if (!q) return true;
      return (
        d.title.toLowerCase().includes(q) ||
        d.description.toLowerCase().includes(q) ||
        d.projectName.toLowerCase().includes(q)
      );
    });
  }, [items, debouncedQuery]);

  const moveDeliverable = async (
    item: OverviewDeliverableCard,
    nextStatus: (typeof KANBAN_STATUSES)[number],
  ) => {
    if (item.status === nextStatus || busyId) return;
    const prev = items;
    setBusyId(item.id);
    setItems((curr) =>
      curr.map((x) => (x.id === item.id ? { ...x, status: nextStatus } : x)),
    );
    try {
      await api(`/api/projects/${item.projectId}/deliverables/${item.id}`, {
        method: "PATCH",
        json: { status: nextStatus },
      });
      ok(`Moved "${item.title}" to ${DELIVERABLE_STATUS[nextStatus].label}.`);
      router.refresh();
    } catch (e) {
      setItems(prev);
      fail(e instanceof ClientApiError ? e.message : "Could not update deliverable.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="min-w-0 space-y-6 overflow-x-hidden">
      {/* Header + Clarity-style View Switcher */}
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-[clamp(1.75rem,3.2vw,2.35rem)] font-semibold leading-tight tracking-[-0.02em] text-ink">
            Welcome back, {userName || "there"}
          </h1>
          <p className="mt-1 text-sm text-ink-3">
            Search projects, move deliverables across your workspace board, or inspect scope clarity.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full border border-rule bg-surface p-1">
            {(
              [
                { id: "projects", label: "Projects", Icon: LayoutGrid },
                { id: "board", label: "Kanban Board", Icon: Kanban },
                { id: "analytics", label: "Scope Chart", Icon: PieChart },
              ] as const
            ).map(({ id, label, Icon }) => {
              const active = view === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => void setView(id)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    active ? "bg-ink text-bg" : "text-ink-3 hover:text-ink"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          <Link
            href="/app/projects/new"
            className="rounded-full bg-ink px-4 py-2 text-xs font-bold uppercase tracking-[0.1em] text-bg transition-transform hover:-translate-y-0.5"
          >
            + New brief
          </Link>
        </div>
      </div>

      {/* Full-width Search & Filter bar */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-rule bg-surface p-2.5">
        <div className="relative flex min-w-[220px] flex-1 items-center">
          <Search className="pointer-events-none absolute left-3 h-4 w-4 text-ink-4" />
          <input
            type="search"
            value={query}
            onChange={(e) => void setQuery(e.target.value)}
            placeholder={
              view === "board"
                ? "Search deliverables, descriptions, or project names…"
                : "Search projects by name, client, or brief text…"
            }
            aria-label="Search workspace"
            className="w-full rounded-xl bg-transparent py-2 pl-9 pr-3 text-sm text-ink placeholder:text-ink-4 focus:outline-none"
          />
        </div>

        {view === "projects" && (
          <div className="flex flex-wrap items-center gap-1 pr-1">
            {(["all", "draft", "in_review", "approved"] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => void setStatusFilter(s)}
                className={`rounded-lg px-2.5 py-1.5 text-[0.6875rem] font-semibold uppercase tracking-wider transition-colors ${
                  statusFilter === s
                    ? "bg-ink text-bg"
                    : "text-ink-3 hover:bg-surface-2 hover:text-ink"
                }`}
              >
                {s.replace("_", " ")}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Clarity-style 3 Soft-Tinted KPI Cards with micro-visuals */}
      <section className="grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-lavender/30 bg-lavender-soft p-5">
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-ink text-bg">
                <FolderKanban className="h-4 w-4" />
              </span>
              <span className="text-sm font-semibold text-ink">Total Deliverables</span>
            </div>
            <span className="mono text-[0.6875rem] text-ink-3">
              {stats.projects} project{stats.projects === 1 ? "" : "s"}
            </span>
          </div>
          <div className="mt-4 flex items-baseline gap-2.5">
            <span className="font-display text-3xl font-semibold leading-none text-ink">
              {totalDeliverables}
            </span>
            <span className="text-xs font-medium text-ink-3">
              {items.filter((d) => d.status === "in_progress").length} in progress ·{" "}
              {items.filter((d) => d.status === "needs_clarification").length} clarify
            </span>
          </div>
          <div className="mt-3 flex h-1.5 w-full overflow-hidden rounded-full bg-bg/75">
            {totalDeliverables > 0 && (
              <>
                <div
                  style={{
                    width: `${(completedDeliverables / totalDeliverables) * 100}%`,
                  }}
                  className="bg-teal"
                />
                <div
                  style={{
                    width: `${(items.filter((d) => d.status === "in_progress").length / totalDeliverables) * 100}%`,
                  }}
                  className="bg-lavender"
                />
                <div
                  style={{
                    width: `${(items.filter((d) => d.status === "needs_clarification").length / totalDeliverables) * 100}%`,
                  }}
                  className="bg-amber"
                />
              </>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 rounded-2xl border border-amber/30 bg-amber-soft p-5">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-ink text-bg">
                <Sparkles className="h-4 w-4" />
              </span>
              <span className="text-sm font-semibold text-ink">Scope Clarity</span>
            </div>
            <div className="mt-4 flex items-baseline gap-2.5">
              <span className="font-display text-3xl font-semibold leading-none text-ink">
                {clarityPct}%
              </span>
              <span className="text-xs font-medium text-ink-3">
                {stats.confirmed}/{totalReqs} confirmed
              </span>
            </div>
            <div className="mt-1.5 text-[0.6875rem] text-ink-3">
              {stats.open} open clarification question{stats.open === 1 ? "" : "s"}
            </div>
          </div>
          <svg viewBox="0 0 60 60" className="h-14 w-14 shrink-0 -rotate-90" aria-hidden>
            <circle cx="30" cy="30" r="22" fill="none" stroke="var(--bg)" strokeWidth="7" />
            {totalReqs > 0 && (
              <>
                <circle
                  cx="30"
                  cy="30"
                  r="22"
                  fill="none"
                  stroke="var(--teal)"
                  strokeWidth="7"
                  strokeDasharray={`${(stats.confirmed / totalReqs) * 138.2} 138.2`}
                />
                <circle
                  cx="30"
                  cy="30"
                  r="22"
                  fill="none"
                  stroke="var(--amber)"
                  strokeWidth="7"
                  strokeDasharray={`${(stats.unclear / totalReqs) * 138.2} 138.2`}
                  strokeDashoffset={-((stats.confirmed / totalReqs) * 138.2)}
                />
                <circle
                  cx="30"
                  cy="30"
                  r="22"
                  fill="none"
                  stroke="var(--coral)"
                  strokeWidth="7"
                  strokeDasharray={`${(stats.missing / totalReqs) * 138.2} 138.2`}
                  strokeDashoffset={-(((stats.confirmed + stats.unclear) / totalReqs) * 138.2)}
                />
              </>
            )}
          </svg>
        </div>

        <div className="rounded-2xl border border-teal/30 bg-teal-soft p-5">
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-ink text-bg">
                <CheckCircle2 className="h-4 w-4" />
              </span>
              <span className="text-sm font-semibold text-ink">Completion &amp; Baselines</span>
            </div>
            <span className="mono rounded-full bg-bg/80 px-2 py-0.5 text-[0.625rem] font-semibold text-teal">
              {stats.baselines} locked
            </span>
          </div>
          <div className="mt-4 flex items-baseline gap-2.5">
            <span className="font-display text-3xl font-semibold leading-none text-ink">
              {completionPct}%
            </span>
            <span className="text-xs font-medium text-ink-3">
              {completedDeliverables} of {totalDeliverables} done
            </span>
          </div>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-bg/75">
            <div
              className="h-full rounded-full bg-teal transition-all"
              style={{ width: `${completionPct}%` }}
            />
          </div>
        </div>
      </section>

      {/* Main View Content */}
      {view === "board" ? (
        <section>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-xl font-semibold text-ink">
                Workspace Deliverables Board
              </h2>
              <p className="text-xs text-ink-3">
                Drag any deliverable card between columns to update its status across your projects.
              </p>
            </div>
            <span className="mono text-xs text-ink-4">
              {filteredDeliverables.length} deliverables
            </span>
          </div>

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {KANBAN_STATUSES.map((colStatus) => {
              const colItems = filteredDeliverables.filter((d) => d.status === colStatus);
              const meta = DELIVERABLE_STATUS[colStatus];
              const isDropTarget = dropCol === colStatus && draggedId !== null;
              return (
                <div
                  key={colStatus}
                  onDragOver={(e) => {
                    if (!draggedId) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    if (dropCol !== colStatus) setDropCol(colStatus);
                  }}
                  onDragLeave={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                      setDropCol((curr) => (curr === colStatus ? null : curr));
                    }
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const movingId = draggedId || e.dataTransfer.getData("text/plain");
                    setDropCol(null);
                    setDraggedId(null);
                    const target = items.find((x) => x.id === movingId);
                    if (target) void moveDeliverable(target, colStatus);
                  }}
                  className={`flex flex-col rounded-2xl border p-3.5 transition-colors ${
                    isDropTarget
                      ? "border-teal bg-teal-soft/20 ring-2 ring-teal"
                      : "border-rule bg-surface"
                  }`}
                >
                  <div className="mb-3 flex items-center justify-between px-1">
                    <span
                      className={`text-[0.6875rem] font-bold uppercase tracking-[0.12em] ${meta.className}`}
                    >
                      {meta.label}
                    </span>
                    <span className="mono rounded-full border border-rule bg-bg px-2 py-0.5 text-[0.625rem] text-ink-4">
                      {colItems.length}
                    </span>
                  </div>

                  <div className="space-y-3">
                    {colItems.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-rule px-3 py-6 text-center text-xs text-ink-4">
                        {isDropTarget ? "Drop here" : "No deliverables"}
                      </div>
                    ) : (
                      colItems.map((d) => {
                        const pct = d.criteriaTotal
                          ? Math.round((d.criteriaDone / d.criteriaTotal) * 100)
                          : 0;
                        return (
                          <div
                            key={d.id}
                            draggable={busyId !== d.id}
                            onDragStart={(e) => {
                              setDraggedId(d.id);
                              e.dataTransfer.setData("text/plain", d.id);
                              e.dataTransfer.effectAllowed = "move";
                            }}
                            onDragEnd={() => {
                              setDraggedId(null);
                              setDropCol(null);
                            }}
                            className={`rounded-xl border border-rule bg-bg p-4 shadow-[var(--shadow-sm)] transition-opacity ${
                              busyId === d.id
                                ? "opacity-50"
                                : "cursor-grab active:cursor-grabbing"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <Badge
                                tone={
                                  d.priority === "critical"
                                    ? "coral"
                                    : d.priority === "high"
                                      ? "amber"
                                      : "neutral"
                                }
                              >
                                {d.priority}
                              </Badge>
                              <Link
                                href={`/app/projects/${d.projectId}/deliverables`}
                                className="mono truncate text-[0.625rem] font-semibold text-teal hover:underline"
                              >
                                {d.projectName}
                              </Link>
                            </div>
                            <h3 className="mt-2.5 font-display text-base leading-snug text-ink">
                              {d.title}
                            </h3>
                            {d.description && (
                              <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink-3">
                                {d.description}
                              </p>
                            )}
                            <div className="mt-3 flex items-center justify-between text-[0.625rem] text-ink-4">
                              <span className="mono">
                                {d.criteriaDone}/{d.criteriaTotal} criteria
                              </span>
                              <span>{pct}%</span>
                            </div>
                            <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-surface-2">
                              <div
                                className="h-full rounded-full bg-teal transition-all"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : view === "analytics" ? (
        chartData.some((d) => d.count > 0) ? (
          <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr] lg:items-stretch">
            <ProjectHealthChart projects={projects} />
            <OverviewChart data={chartData} />
          </div>
        ) : (
          <ChartEmptyState />
        )
      ) : (
        <section>
          <div className="mb-4 flex items-center justify-between">
            <span className="label text-ink-4">
              {filteredProjects.length} project{filteredProjects.length === 1 ? "" : "s"}
            </span>
            <Link
              href="/app/projects"
              className="text-xs font-bold uppercase tracking-[0.12em] text-ink-3 hover:text-teal"
            >
              Manage list →
            </Link>
          </div>

          {filteredProjects.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-rule bg-surface px-6 py-12 text-center">
              <p className="font-display text-xl font-semibold text-ink">
                {projects.length === 0 ? "Welcome to BriefReady" : "No matching projects"}
              </p>
              <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-ink-3">
                {projects.length === 0
                  ? "Start by pasting a client email, chat log, or brief. BriefReady traces every requirement back to the original text, builds your Kanban board, and guards scope."
                  : "Try clearing your search or switching the status filter."}
              </p>
              {projects.length === 0 && (
                <div className="mt-6 flex justify-center">
                  <Link
                    href="/app/projects/new"
                    className="rounded-full bg-ink px-5 py-2.5 text-xs font-semibold text-bg transition-transform hover:-translate-y-0.5"
                  >
                    + Paste your first client request
                  </Link>
                </div>
              )}
            </div>
          ) : (
            <div className="min-w-0 space-y-5">
              {/* "Projects in Progress" Mini Ring Focus Strip */}
              {filteredProjects.length > 1 && (
                <div className="min-w-0 overflow-hidden rounded-2xl border border-rule bg-surface p-4 shadow-[var(--shadow-sm)]">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-ink-4">
                      Projects in progress
                    </span>
                    <span className="mono text-[0.6875rem] text-ink-4">
                      Scope clarity %
                    </span>
                  </div>
                  <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                    {filteredProjects.slice(0, 4).map((p, idx) => {
                      const totalR = p.confirmed + p.unclear + p.missing;
                      const pct = totalR > 0 ? Math.round((p.confirmed / totalR) * 100) : 0;
                      const dash = (pct / 100) * 87.96;
                      const isLead = idx === 0;
                      return (
                        <Link
                          key={`ring-${p.id}`}
                          href={`/app/projects/${p.id}`}
                          className={`group flex min-w-0 w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 transition-all ${
                            isLead
                              ? "border-teal bg-teal text-bg shadow-[var(--shadow-sm)] hover:opacity-95"
                              : "border-rule bg-bg text-ink hover:border-teal/50 hover:bg-surface-2/60"
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <div className="relative h-9 w-9 shrink-0">
                              <svg viewBox="0 0 36 36" className="h-full w-full -rotate-90" aria-hidden>
                                <circle
                                  cx="18"
                                  cy="18"
                                  r="14"
                                  fill="none"
                                  stroke={isLead ? "rgba(255,255,255,0.28)" : "var(--surface-2)"}
                                  strokeWidth="3.5"
                                />
                                <circle
                                  cx="18"
                                  cy="18"
                                  r="14"
                                  fill="none"
                                  stroke={isLead ? "#ffffff" : "var(--teal)"}
                                  strokeWidth="3.5"
                                  strokeLinecap="round"
                                  strokeDasharray={`${dash} 87.96`}
                                />
                              </svg>
                              <span
                                className={`mono absolute inset-0 flex items-center justify-center text-[0.5625rem] font-bold ${
                                  isLead ? "text-bg" : "text-ink"
                                }`}
                              >
                                {pct}%
                              </span>
                            </div>
                            <div className="min-w-0">
                              <div className="truncate text-xs font-semibold">{p.name}</div>
                              <div
                                className={`truncate text-[0.6875rem] ${
                                  isLead ? "text-bg/80" : "text-ink-3"
                                }`}
                              >
                                {p.unclear + p.missing > 0
                                  ? `${p.unclear + p.missing} open gaps`
                                  : p.baselineVersion
                                    ? `Baseline v${p.baselineVersion}`
                                    : `${p.reqCount} reqs`}
                              </div>
                            </div>
                          </div>
                          <ChevronRight
                            className={`h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5 ${
                              isLead ? "text-bg/85" : "text-ink-4"
                            }`}
                          />
                        </Link>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="grid min-w-0 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {filteredProjects.map((p) => {
                const totalR = p.confirmed + p.unclear + p.missing;
                const clarityItemPct =
                  totalR > 0 ? Math.round((p.confirmed / totalR) * 100) : 0;
                const statusPill =
                  p.status === "approved"
                    ? "border-teal/30 bg-teal-soft text-teal"
                    : p.status === "in_review"
                      ? "border-amber/30 bg-amber-soft text-amber"
                      : "border-lavender/30 bg-lavender-soft text-lavender";

                const badgeText = p.baselineVersion
                  ? `Baseline v${p.baselineVersion}`
                  : p.status === "in_review"
                    ? "In review"
                    : "Draft";

                return (
                  <article
                    key={p.id}
                    className="group flex min-w-0 flex-col justify-between overflow-hidden rounded-2xl border border-rule bg-surface p-5 shadow-[var(--shadow-sm)] transition-all duration-150 hover:-translate-y-0.5 hover:border-rule-strong hover:shadow-[var(--shadow-md)]"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`mono rounded-full border px-2.5 py-0.5 text-[0.625rem] font-semibold uppercase tracking-wider ${statusPill}`}
                        >
                          {badgeText}
                        </span>

                        <div className="flex items-center gap-1">
                          <Link
                            href={`/app/projects/${p.id}/evidence`}
                            title="Requirements"
                            aria-label={`Requirements for ${p.name}`}
                            className="rounded-lg p-1.5 text-ink-3 transition-colors hover:bg-surface-2 hover:text-ink"
                          >
                            <FileSearch className="h-3.5 w-3.5" />
                          </Link>
                          <Link
                            href={`/app/projects/${p.id}/deliverables`}
                            title="Tasks & Kanban"
                            aria-label={`Tasks & Kanban for ${p.name}`}
                            className="rounded-lg p-1.5 text-ink-3 transition-colors hover:bg-surface-2 hover:text-ink"
                          >
                            <Layers className="h-3.5 w-3.5" />
                          </Link>
                          <Link
                            href={`/app/projects/${p.id}/scopeguard`}
                            title="Scope Check"
                            aria-label={`Scope Check for ${p.name}`}
                            className="rounded-lg p-1.5 text-ink-3 transition-colors hover:bg-surface-2 hover:text-ink"
                          >
                            <ShieldCheck className="h-3.5 w-3.5" />
                          </Link>
                        </div>
                      </div>

                      <Link href={`/app/projects/${p.id}`} className="mt-4 block">
                        <h3 className="truncate font-display text-lg font-semibold tracking-tight text-ink transition-colors group-hover:text-teal">
                          {p.name}
                        </h3>
                        <p className="mt-0.5 truncate text-xs text-ink-3">
                          {p.client || "Client workspace"} · updated {p.updatedAt}
                        </p>
                      </Link>

                      <Link
                        href={`/app/projects/${p.id}`}
                        className="mt-4 block rounded-xl bg-surface-2 p-3.5 transition-colors hover:bg-bg-deep"
                      >
                        <p className="line-clamp-3 text-xs leading-relaxed text-ink-2">
                          {p.excerpt}
                        </p>
                      </Link>

                      {/* Scope Clarity Capsule Bar */}
                      <div className="mt-4 space-y-1.5">
                        <div className="flex items-center justify-between text-[0.6875rem]">
                          <span className="font-medium text-ink-3">Scope clarity</span>
                          <span className="mono font-semibold text-ink">
                            {clarityItemPct}%
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-2">
                          <div
                            className="h-full rounded-full bg-teal transition-all"
                            style={{ width: `${clarityItemPct}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-rule pt-3.5 text-xs">
                      <div className="flex items-center gap-4">
                        <span className="text-ink-3">
                          <strong className="font-semibold text-ink">{p.reqCount}</strong> reqs
                        </span>
                        <span className="text-ink-3">
                          <strong className="font-semibold text-ink">{p.delCount}</strong> tasks
                        </span>
                      </div>
                      <Link
                        href={`/app/projects/${p.id}`}
                        className="font-semibold text-teal transition-colors group-hover:text-ink"
                      >
                        Open →
                      </Link>
                    </div>
                  </article>
                );
              })}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
