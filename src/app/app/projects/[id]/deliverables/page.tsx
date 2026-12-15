"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { parseAsString, parseAsStringLiteral, useQueryState } from "nuqs";
import { useDebounce } from "use-debounce";
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type SortingState,
} from "@tanstack/react-table";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  GripVertical,
  HelpCircle,
  LayoutGrid,
  Link2,
  List,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { api, ClientApiError, DELIVERABLE_STATUS } from "@/lib/client";
import {
  Badge,
  Button,
  DialogModal,
  EmptyState,
  Field,
  InfoTooltip,
  Spinner,
  inputClass,
  textareaClass,
  useToast,
} from "@/components/ui";
import { criteriaByDeliverable, useProject } from "@/lib/use-project";
import { deliverableProgress } from "@/lib/brief";
import type { AcceptanceCriterion, Deliverable, Requirement } from "@/db/schema";

const PRIORITIES = ["critical", "high", "medium", "low"] as const;
type PriorityFilter = "all" | (typeof PRIORITIES)[number];
const STATUSES = Object.keys(DELIVERABLE_STATUS) as (keyof typeof DELIVERABLE_STATUS)[];

/** The API joins the linked requirement onto each deliverable row. */
type DeliverableRow = Deliverable & { requirement: Requirement | null };

const PRIORITY_TONE = {
  critical: "coral",
  high: "amber",
  medium: "lavender",
  low: "neutral",
} as const;

export default function DeliverablesPage() {
  const { id } = useParams<{ id: string }>();
  const { data, loading, error, reload } = useProject(id);
  const { node, ok, error: fail } = useToast();

  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [filter, setFilter] = useQueryState("status", parseAsString.withDefault("all"));
  const [priorityFilter, setPriorityFilter] = useQueryState(
    "priority",
    parseAsStringLiteral(["all", "critical", "high", "medium", "low"]).withDefault("all"),
  );
  const [query, setQuery] = useQueryState("q", parseAsString.withDefault(""));
  const [debouncedQuery] = useDebounce(query, 200);
  const [view, setView] = useQueryState(
    "view",
    parseAsStringLiteral(["board", "list"]).withDefault("board"),
  );
  const [sorting, setSorting] = useState<SortingState>([]);
  const [busy, setBusy] = useState(false);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropCol, setDropCol] = useState<string | null>(null);

  const deliverables = useMemo(
    () => (data?.deliverables ?? []) as unknown as DeliverableRow[],
    [data],
  );
  const requirements = (data?.requirements ?? []) as unknown as Requirement[];
  const criteriaMap = useMemo(
    () => criteriaByDeliverable((data?.criteria ?? []) as unknown as AcceptanceCriterion[]),
    [data],
  );

  const visible = useMemo(() => {
    return deliverables.filter((d) => {
      if (filter !== "all" && d.status !== filter) return false;
      if (priorityFilter !== "all" && d.priority !== priorityFilter) return false;
      if (!debouncedQuery.trim()) return true;
      const s = debouncedQuery.toLowerCase();
      return (
        d.title.toLowerCase().includes(s) ||
        d.description.toLowerCase().includes(s) ||
        d.notes.toLowerCase().includes(s) ||
        (d.requirement?.title ?? "").toLowerCase().includes(s)
      );
    });
  }, [deliverables, filter, priorityFilter, debouncedQuery]);

  const patch = async (
    did: string,
    body: Record<string, unknown>,
    msg: string,
  ) => {
    setBusy(true);
    try {
      await api(`/api/projects/${id}/deliverables/${did}`, {
        method: "PATCH",
        json: body,
      });
      await reload();
      ok(msg);
      return true;
    } catch (e) {
      fail(e instanceof ClientApiError ? e.message : "Could not save.");
      return false;
    } finally {
      setBusy(false);
    }
  };

  const remove = async (did: string) => {
    setBusy(true);
    try {
      await api(`/api/projects/${id}/deliverables/${did}`, { method: "DELETE" });
      setConfirmDeleteId(null);
      if (editingId === did) setEditingId(null);
      await reload();
      ok("Deliverable deleted.");
    } catch (e) {
      fail(e instanceof ClientApiError ? e.message : "Could not delete.");
    } finally {
      setBusy(false);
    }
  };

  const columnHelper = createColumnHelper<DeliverableRow>();
  const columns = useMemo(
    () => [
      columnHelper.accessor("title", {
        header: "Deliverable",
        cell: (info) => {
          const d = info.row.original;
          return (
            <div className="min-w-0">
              <div className="font-display text-base font-medium text-ink">{d.title}</div>
              {d.description && (
                <p className="mt-0.5 line-clamp-1 text-xs text-ink-3">{d.description}</p>
              )}
              {d.requirement && (
                <Link
                  href={`/app/projects/${id}/evidence`}
                  className="mt-1 inline-flex items-center gap-1 text-[0.6875rem] font-medium text-teal hover:underline"
                >
                  <Link2 className="h-3 w-3" />
                  {d.requirement.title}
                </Link>
              )}
            </div>
          );
        },
      }),
      columnHelper.accessor("priority", {
        header: "Priority",
        cell: (info) => {
          const p = info.getValue();
          return (
            <Badge tone={PRIORITY_TONE[p as keyof typeof PRIORITY_TONE] ?? "neutral"}>
              {p}
            </Badge>
          );
        },
      }),
      columnHelper.accessor("status", {
        header: "Status",
        cell: (info) => {
          const d = info.row.original;
          return (
            <select
              aria-label="Status"
              value={d.status}
              disabled={busy}
              onChange={(e) =>
                void patch(d.id, { status: e.target.value }, "Status updated.")
              }
              className="rounded-lg border border-rule bg-surface px-2.5 py-1 text-[0.6875rem] font-semibold uppercase tracking-wider text-ink-2 focus:border-teal focus:outline-none"
            >
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {DELIVERABLE_STATUS[s].label}
                </option>
              ))}
            </select>
          );
        },
      }),
      columnHelper.display({
        id: "criteria",
        header: "Criteria",
        cell: (info) => {
          const crit = criteriaMap.get(info.row.original.id) ?? [];
          const met = crit.filter((c) => c.done).length;
          return (
            <span className="mono text-xs text-ink-3">
              {met}/{crit.length}
            </span>
          );
        },
      }),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [busy, criteriaMap, id],
  );

  const table = useReactTable({
    data: visible,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  const totalCriteria = (data?.criteria ?? []).length;
  const doneCriteria = ((data?.criteria ?? []) as unknown as AcceptanceCriterion[]).filter(
    (c) => c.done,
  ).length;
  const { done: completed, inProgress, needsClarification, percent } =
    deliverableProgress(deliverables);

  const editingDeliverable = useMemo(
    () => deliverables.find((d) => d.id === editingId) ?? null,
    [deliverables, editingId],
  );

  if (loading) {
    return (
      <div className="flex items-center gap-3 py-16 text-ink-3">
        <Spinner /> Loading deliverables…
      </div>
    );
  }
  if (error || !data) {
    return <EmptyState title="Could not load deliverables" body={error ?? ""} code="ERR" />;
  }

  return (
    <div className="space-y-6">
      {node}

      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-rule pb-5">
        <div>
          <div className="flex items-center gap-2">
            <span className="label text-ink-4">Tasks &amp; Kanban</span>
            <InfoTooltip label="Drag cards between columns (or use the status selector), click Edit to manage testable acceptance criteria in a full modal, or switch to List view for sorting.">
              <button
                type="button"
                aria-label="How Kanban deliverables work"
                className="inline-flex h-5 w-5 items-center justify-center rounded-full text-ink-4 hover:bg-surface-2 hover:text-ink"
              >
                <HelpCircle className="h-3.5 w-3.5" />
              </button>
            </InfoTooltip>
          </div>
          <h1 className="mt-2 font-display text-[clamp(1.75rem,3.4vw,2.5rem)] font-semibold leading-[1.05] tracking-[-0.02em]">
            {completed} of {deliverables.length} delivered
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-ink-3">
            Drag cards across columns to update status, track testable acceptance criteria,
            or switch to List view for sortable table triage.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 no-print">
          <div className="inline-flex rounded-full border border-rule bg-surface p-1">
            {(
              [
                { id: "board" as const, label: "Board", icon: LayoutGrid },
                { id: "list" as const, label: "List", icon: List },
              ] as const
            ).map((m) => {
              const Icon = m.icon;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setView(m.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    view === m.id ? "bg-ink text-bg" : "text-ink-3 hover:text-ink"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {m.label}
                </button>
              );
            })}
          </div>
          <Button onClick={() => setCreating((v) => !v)}>
            <Plus className="h-3.5 w-3.5" />
            {creating ? "Cancel" : "Add task"}
          </Button>
        </div>
      </div>

      {/* 4-card interactive KPI filter strip + progress bar */}
      <div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(
            [
              {
                key: "all",
                label: "Delivery Progress",
                value: `${percent}%`,
                sub: `${completed}/${deliverables.length} completed`,
                icon: CheckCircle2,
                activeCls: "border-teal bg-teal-soft/50 shadow-[var(--shadow-sm)]",
                badgeCls: "bg-teal-soft text-teal",
              },
              {
                key: "completed",
                label: "Criteria Met",
                value: `${doneCriteria}/${totalCriteria}`,
                sub: "Click to view done",
                icon: Sparkles,
                activeCls: "border-lavender bg-lavender-soft/50 shadow-[var(--shadow-sm)]",
                badgeCls: "bg-lavender-soft text-lavender",
              },
              {
                key: "in_progress",
                label: "In Progress",
                value: String(inProgress),
                sub: "Active build work",
                icon: Clock,
                activeCls: "border-amber bg-amber-soft/50 shadow-[var(--shadow-sm)]",
                badgeCls: "bg-amber-soft text-amber",
              },
              {
                key: "needs_clarification",
                label: "Needs Clarification",
                value: String(needsClarification),
                sub: "Blocked on client",
                icon: AlertCircle,
                activeCls: "border-coral bg-coral-soft/50 shadow-[var(--shadow-sm)]",
                badgeCls: "bg-coral-soft text-coral",
              },
            ] as const
          ).map((card) => {
            const Icon = card.icon;
            const active = filter === card.key;
            return (
              <button
                key={card.key}
                type="button"
                onClick={() => setFilter(active && card.key !== "all" ? "all" : card.key)}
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
                    className={`flex h-7 w-7 items-center justify-center rounded-lg ${card.badgeCls}`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                </div>
                <div className="mt-3 flex items-baseline justify-between gap-2">
                  <span className="font-display text-2xl font-semibold text-ink">
                    {card.value}
                  </span>
                  <span className="text-xs text-ink-4">{card.sub}</span>
                </div>
              </button>
            );
          })}
        </div>
        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-surface-2">
          <div
            className="h-1.5 rounded-full bg-teal transition-all duration-700"
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>

      {/* Unified Search + Status & Priority Filter Bar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rule bg-surface p-2.5">
        <div className="relative flex min-w-[220px] flex-1 items-center">
          <Search className="pointer-events-none absolute left-3 h-4 w-4 text-ink-4" />
          <input
            id="d-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search deliverables"
            className="w-full rounded-xl bg-transparent py-2 pl-9 pr-3 text-sm text-ink placeholder:text-ink-4 focus:outline-none"
            placeholder="Search title, description, notes, or linked requirement…"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 pr-1">
          <div className="flex flex-wrap items-center gap-1">
            {(["all", ...STATUSES] as string[]).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setFilter(s)}
                className={`rounded-lg px-2.5 py-1.5 text-[0.6875rem] font-semibold uppercase tracking-wider transition-colors ${
                  filter === s
                    ? "bg-ink text-bg"
                    : "text-ink-3 hover:bg-surface-2 hover:text-ink"
                }`}
              >
                {s === "all" ? "All" : DELIVERABLE_STATUS[s as keyof typeof DELIVERABLE_STATUS].label}
              </button>
            ))}
          </div>

          <span className="hidden h-4 w-px bg-rule sm:inline-block" />

          <select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) => void setPriorityFilter(e.target.value as PriorityFilter)}
            className="rounded-lg border border-rule bg-surface px-2.5 py-1.5 text-[0.6875rem] font-semibold uppercase tracking-wider text-ink-2 focus:border-teal focus:outline-none"
          >
            <option value="all">All priorities</option>
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
      </div>

      {creating && (
        <CreateDeliverable
          projectId={id}
          requirements={requirements}
          onCancel={() => setCreating(false)}
          onDone={async () => {
            setCreating(false);
            await reload();
            ok("Deliverable added.");
          }}
          onError={(m) => fail(m)}
        />
      )}

      {visible.length === 0 ? (
        <EmptyState
          title={deliverables.length ? "Nothing matches this filter" : "No deliverables yet"}
          body={
            deliverables.length
              ? "Try clearing the search query or resetting status and priority filters."
              : "Deliverables are seeded from confirmed requirements during analysis, and you can add your own at any time."
          }
          code="00"
          action={
            deliverables.length ? (
              <Button
                variant="outline"
                onClick={() => {
                  void setFilter("all");
                  void setPriorityFilter("all");
                  void setQuery("");
                }}
              >
                Reset filters
              </Button>
            ) : undefined
          }
        />
      ) : view === "board" ? (
        <div
          className={
            filter === "all"
              ? "grid gap-4 md:grid-cols-2 xl:grid-cols-4"
              : "grid max-w-2xl gap-4"
          }
        >
          {(filter === "all" ? STATUSES : STATUSES.filter((s) => s === filter)).map(
            (colStatus) => {
              const colItems = visible.filter((d) => d.status === colStatus);
              const colMeta = DELIVERABLE_STATUS[colStatus];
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
                    if (!movingId || busy) return;
                    const item = deliverables.find((x) => x.id === movingId);
                    if (!item || item.status === colStatus) return;
                    void patch(movingId, { status: colStatus }, `Moved to ${colMeta.label}.`);
                  }}
                  className={`flex flex-col rounded-2xl border p-3.5 transition-colors ${
                    isDropTarget
                      ? "border-teal bg-teal-soft/20 ring-2 ring-teal"
                      : "border-rule bg-surface"
                  }`}
                >
                  <div className="mb-3 flex items-center justify-between px-1">
                    <span
                      className={`text-[0.6875rem] font-bold uppercase tracking-[0.12em] ${colMeta.className}`}
                    >
                      {colMeta.label}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="mono rounded-full border border-rule bg-bg px-2 py-0.5 text-[0.625rem] text-ink-3">
                        {colItems.length}
                      </span>
                      <button
                        type="button"
                        aria-label={`Add task to ${colMeta.label}`}
                        onClick={() => setCreating(true)}
                        className="flex h-5 w-5 items-center justify-center rounded-md text-ink-4 hover:bg-surface-2 hover:text-ink"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-3">
                    {colItems.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-rule px-3 py-8 text-center text-xs text-ink-4">
                        {isDropTarget ? "Drop card here" : "No tasks"}
                      </div>
                    ) : (
                      colItems.map((d) => {
                        const crit = criteriaMap.get(d.id) ?? [];
                        const met = crit.filter((c) => c.done).length;
                        const pct = crit.length ? Math.round((met / crit.length) * 100) : 0;
                        const isConfirmingDel = confirmDeleteId === d.id;

                        return (
                          <div
                            key={d.id}
                            draggable={!busy}
                            onDragStart={(e) => {
                              setDraggedId(d.id);
                              e.dataTransfer.setData("text/plain", d.id);
                              e.dataTransfer.effectAllowed = "move";
                            }}
                            onDragEnd={() => {
                              setDraggedId(null);
                              setDropCol(null);
                            }}
                            className={`group rounded-xl border border-rule bg-bg p-4 shadow-[var(--shadow-sm)] transition-all hover:border-ink-4 ${
                              !busy ? "cursor-grab active:cursor-grabbing" : ""
                            } ${draggedId === d.id ? "opacity-50" : ""}`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5">
                                <GripVertical className="h-3.5 w-3.5 text-ink-4" />
                                <Badge
                                  tone={
                                    PRIORITY_TONE[d.priority as keyof typeof PRIORITY_TONE] ??
                                    "neutral"
                                  }
                                >
                                  {d.priority}
                                </Badge>
                              </div>
                              <span className="mono text-[0.6875rem] text-ink-4">
                                {met}/{crit.length} criteria
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={() => setEditingId(d.id)}
                              className="mt-2.5 block w-full text-left font-display text-base font-medium leading-snug text-ink hover:text-teal"
                            >
                              {d.title}
                            </button>

                            {d.description && (
                              <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink-3">
                                {d.description}
                              </p>
                            )}

                            {d.requirement && (
                              <Link
                                href={`/app/projects/${id}/evidence`}
                                className="mt-2 inline-flex max-w-full items-center gap-1 truncate rounded-full border border-rule bg-surface px-2 py-0.5 text-[0.6875rem] font-medium text-ink-3 hover:border-teal hover:text-teal"
                              >
                                <Link2 className="h-3 w-3 shrink-0 text-teal" />
                                <span className="truncate">{d.requirement.title}</span>
                              </Link>
                            )}

                            <div className="mt-3.5 space-y-1.5">
                              <div className="flex items-center justify-between text-[0.6875rem]">
                                <span className="font-medium text-ink-3">Criteria met</span>
                                <span className="mono font-semibold text-ink">{pct}%</span>
                              </div>
                              <div
                                className="h-2 w-full overflow-hidden rounded-full bg-surface-2"
                                title={`${pct}% criteria complete (${met} of ${crit.length} verified)`}
                              >
                                <div
                                  className="h-full rounded-full bg-teal transition-all"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>

                            <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-rule pt-2.5 no-print">
                              <select
                                aria-label="Status"
                                value={d.status}
                                disabled={busy}
                                onChange={(e) =>
                                  void patch(
                                    d.id,
                                    { status: e.target.value },
                                    "Status updated.",
                                  )
                                }
                                className="min-w-0 flex-1 rounded-lg border border-rule bg-surface px-2 py-1 text-[0.6875rem] font-semibold uppercase tracking-wider text-ink-2 focus:border-teal focus:outline-none"
                              >
                                {STATUSES.map((s) => (
                                  <option key={s} value={s}>
                                    {DELIVERABLE_STATUS[s].label}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={() => setEditingId(d.id)}
                                className="inline-flex items-center gap-1 rounded-lg border border-rule bg-surface px-2 py-1 text-[0.6875rem] font-medium text-ink-2 transition-colors hover:border-ink-4 hover:text-ink"
                              >
                                <Pencil className="h-3 w-3" />
                                Edit
                              </button>
                              {isConfirmingDel ? (
                                <div className="inline-flex items-center gap-1 rounded-lg border border-coral/40 bg-coral-soft/60 px-2 py-1">
                                  <button
                                    type="button"
                                    onClick={() => void remove(d.id)}
                                    disabled={busy}
                                    className="text-[0.6875rem] font-semibold text-coral hover:underline"
                                  >
                                    Del
                                  </button>
                                  <span className="text-ink-4">/</span>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="text-[0.6875rem] text-ink-3 hover:text-ink"
                                  >
                                    No
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  aria-label="Delete deliverable"
                                  onClick={() => setConfirmDeleteId(d.id)}
                                  disabled={busy}
                                  className="inline-flex items-center justify-center rounded-lg border border-rule bg-surface p-1.5 text-ink-3 transition-colors hover:border-coral/50 hover:text-coral disabled:opacity-50"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            },
          )}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-rule bg-surface shadow-[var(--shadow-sm)]">
          <table className="w-full border-collapse text-left">
            <thead>
              {table.getHeaderGroups().map((hg) => (
                <tr key={hg.id} className="border-b border-rule bg-surface-2/70">
                  {hg.headers.map((header) => (
                    <th
                      key={header.id}
                      onClick={header.column.getToggleSortingHandler()}
                      className={`label px-4 py-3 text-ink-4 ${
                        header.column.getCanSort()
                          ? "cursor-pointer select-none hover:text-ink"
                          : ""
                      }`}
                    >
                      {flexRender(header.column.columnDef.header, header.getContext())}
                      {header.column.getIsSorted() === "asc"
                        ? " ↑"
                        : header.column.getIsSorted() === "desc"
                          ? " ↓"
                          : ""}
                    </th>
                  ))}
                  <th className="label px-4 py-3 text-right text-ink-4 no-print">
                    Actions
                  </th>
                </tr>
              ))}
            </thead>
            <tbody>
              {table.getRowModel().rows.map((row) => {
                const d = row.original;
                const isConfirmingDel = confirmDeleteId === d.id;
                return (
                  <tr
                    key={d.id}
                    className="border-b border-rule last:border-b-0 hover:bg-surface-2/40"
                  >
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id} className="px-4 py-3.5 align-top">
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                    <td className="px-4 py-3.5 text-right align-top no-print">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingId(d.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rule bg-surface px-2.5 py-1 text-xs font-medium text-ink-2 hover:border-ink-4 hover:text-ink"
                        >
                          <Pencil className="h-3 w-3" />
                          Edit
                        </button>
                        {isConfirmingDel ? (
                          <div className="inline-flex items-center gap-1 rounded-lg border border-coral/40 bg-coral-soft/60 px-2 py-1">
                            <button
                              type="button"
                              onClick={() => void remove(d.id)}
                              disabled={busy}
                              className="text-xs font-semibold text-coral hover:underline"
                            >
                              Confirm
                            </button>
                            <span className="text-ink-4">/</span>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="text-xs text-ink-3 hover:text-ink"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            aria-label="Delete deliverable"
                            onClick={() => setConfirmDeleteId(d.id)}
                            disabled={busy}
                            className="inline-flex items-center justify-center rounded-lg border border-rule bg-surface p-1.5 text-ink-3 hover:border-coral/50 hover:text-coral disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Spacious Edit Deliverable Modal */}
      <DialogModal
        open={Boolean(editingDeliverable)}
        onOpenChange={(open) => {
          if (!open) setEditingId(null);
        }}
        title={editingDeliverable ? editingDeliverable.title : "Edit deliverable"}
        description="Update deliverable details, status, and testable acceptance criteria."
      >
        {editingDeliverable && (
          <DeliverableEditor
            key={editingDeliverable.id}
            deliverable={editingDeliverable}
            criteria={criteriaMap.get(editingDeliverable.id) ?? []}
            requirements={requirements}
            busy={busy}
            onCancel={() => setEditingId(null)}
            onSave={async (body) => {
              const saved = await patch(
                editingDeliverable.id,
                body,
                "Deliverable saved.",
              );
              if (saved) setEditingId(null);
            }}
          />
        )}
      </DialogModal>
    </div>
  );
}

/* ================================================================ */

function DeliverableEditor({
  deliverable,
  criteria,
  requirements,
  busy,
  onCancel,
  onSave,
}: {
  deliverable: Deliverable;
  criteria: AcceptanceCriterion[];
  requirements: Requirement[];
  busy: boolean;
  onCancel: () => void;
  onSave: (body: Record<string, unknown>) => Promise<void>;
}) {
  const [title, setTitle] = useState(deliverable.title);
  const [description, setDescription] = useState(deliverable.description);
  const [priority, setPriority] = useState(deliverable.priority);
  const [status, setStatus] = useState(deliverable.status);
  const [notes, setNotes] = useState(deliverable.notes);
  const [requirementId, setRequirementId] = useState(deliverable.requirementId ?? "");
  const [list, setList] = useState(criteria.map((c) => ({ ...c })));

  return (
    <div className="max-h-[72vh] space-y-4 overflow-y-auto pr-1">
      <Field label="Title" htmlFor="dd-t">
        <input
          id="dd-t"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className={inputClass}
        />
      </Field>

      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Status" htmlFor="dd-s">
          <select
            id="dd-s"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className={inputClass}
          >
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {DELIVERABLE_STATUS[s].label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Priority" htmlFor="dd-p">
          <select
            id="dd-p"
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
            className={inputClass}
          >
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Linked requirement" htmlFor="dd-r">
          <select
            id="dd-r"
            value={requirementId}
            onChange={(e) => setRequirementId(e.target.value)}
            className={inputClass}
          >
            <option value="">— none —</option>
            {requirements.map((r) => (
              <option key={r.id} value={r.id}>
                {r.title.slice(0, 60)}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <Field label="Description" htmlFor="dd-d">
        <textarea
          id="dd-d"
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className={textareaClass}
        />
      </Field>

      <div className="rounded-xl border border-rule bg-surface-2/40 p-3.5">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <span className="label text-ink-3">Acceptance criteria</span>
          <span className="text-[0.6875rem] text-ink-4">
            {list.filter((c) => c.done).length}/{list.length} complete
          </span>
        </div>

        <ul className="space-y-2">
          {list.map((c, i) => (
            <li key={c.id ?? `new-${i}`} className="flex items-start gap-2">
              <input
                type="checkbox"
                checked={c.done}
                onChange={(e) =>
                  setList((l) =>
                    l.map((x, j) => (j === i ? { ...x, done: e.target.checked } : x)),
                  )
                }
                className="mt-2.5 h-4 w-4 shrink-0 rounded accent-[var(--teal)]"
                aria-label="Criterion met"
              />
              <textarea
                rows={1}
                maxLength={300}
                value={c.text}
                placeholder="Testable acceptance condition…"
                onChange={(e) =>
                  setList((l) =>
                    l.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)),
                  )
                }
                className={`${textareaClass} py-1.5 text-sm`}
              />
              <div className="flex shrink-0 items-center gap-1 pt-1">
                {c.origin === "suggested" && (
                  <button
                    type="button"
                    onClick={() =>
                      setList((l) =>
                        l.map((x, j) =>
                          j === i ? { ...x, origin: "confirmed" as const } : x,
                        ),
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-lavender/40 bg-lavender-soft/60 px-2 py-1 text-[0.625rem] font-semibold uppercase tracking-wider text-lavender hover:bg-lavender-soft"
                    title="Confirm AI-suggested criterion"
                  >
                    <Check className="h-3 w-3" />
                    Confirm
                  </button>
                )}
                <button
                  type="button"
                  aria-label="Remove criterion"
                  onClick={() => setList((l) => l.filter((_, j) => j !== i))}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-rule bg-surface text-ink-4 hover:border-coral/50 hover:text-coral"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            </li>
          ))}
        </ul>

        <button
          type="button"
          onClick={() =>
            setList((l) => [
              ...l,
              {
                id: undefined,
                text: "",
                origin: "user" as const,
                done: false,
                position: l.length,
                deliverableId: deliverable.id,
                createdAt: new Date(),
              } as unknown as AcceptanceCriterion,
            ])
          }
          className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-rule bg-surface px-3 py-1.5 text-xs font-medium text-ink-2 hover:border-teal hover:text-teal"
        >
          <Plus className="h-3.5 w-3.5" />
          Add criterion
        </button>
      </div>

      <Field label="Internal notes" htmlFor="dd-n">
        <textarea
          id="dd-n"
          rows={2}
          maxLength={2000}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className={textareaClass}
          placeholder="Internal notes — never shown to the client"
        />
      </Field>

      <div className="flex justify-end gap-2 pt-2">
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          disabled={busy || title.trim().length < 2}
          onClick={() =>
            void onSave({
              title,
              description,
              priority,
              status,
              notes,
              requirementId: requirementId || null,
              criteria: list.map((c, i) => ({
                id: c.id,
                text: c.text.trim() || "Untitled criterion",
                origin: c.origin,
                done: c.done,
                position: i,
              })),
            })
          }
        >
          {busy ? "Saving…" : "Save deliverable"}
        </Button>
      </div>
    </div>
  );
}

function CreateDeliverable({
  projectId,
  requirements,
  onCancel,
  onDone,
  onError,
}: {
  projectId: string;
  requirements: Requirement[];
  onCancel: () => void;
  onDone: () => void;
  onError: (m: string) => void;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState("medium");
  const [requirementId, setRequirementId] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <div className="rounded-2xl border border-teal/40 bg-surface p-5 shadow-[var(--shadow-sm)] no-print">
      <div className="flex items-center justify-between gap-2">
        <div className="label text-teal">New deliverable</div>
        <button
          type="button"
          onClick={onCancel}
          className="text-xs text-ink-3 hover:text-ink"
        >
          Close
        </button>
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <Field label="Title" htmlFor="nd-t">
          <input
            id="nd-t"
            maxLength={160}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className={inputClass}
            placeholder="What will be handed over"
          />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Priority" htmlFor="nd-p">
            <select
              id="nd-p"
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
              className={inputClass}
            >
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Requirement" htmlFor="nd-r">
            <select
              id="nd-r"
              value={requirementId}
              onChange={(e) => setRequirementId(e.target.value)}
              className={inputClass}
            >
              <option value="">— none —</option>
              {requirements.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title.slice(0, 60)}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </div>
      <div className="mt-4">
        <Field label="Description" htmlFor="nd-d">
          <textarea
            id="nd-d"
            rows={2}
            maxLength={1000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className={textareaClass}
            placeholder="Describe what constitutes delivery…"
          />
        </Field>
      </div>
      <div className="mt-4 flex gap-2">
        <Button
          disabled={busy || title.trim().length < 2}
          onClick={async () => {
            setBusy(true);
            try {
              await api(`/api/projects/${projectId}/deliverables`, {
                json: { title, description, priority, requirementId: requirementId || null },
              });
              onDone();
            } catch (e) {
              onError(
                e instanceof ClientApiError ? e.message : "Could not create it.",
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? "Adding…" : "Add deliverable"}
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
