"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { parseAsString, parseAsStringLiteral, useQueryState } from "nuqs";
import { useDebounce } from "use-debounce";
import { DropdownMenu } from "radix-ui";
import {
  ArrowUpRight,
  CheckCircle2,
  Clock,
  FileText,
  FolderKanban,
  HelpCircle,
  LayoutGrid,
  List,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { api, ClientApiError } from "@/lib/client";
import {
  Badge,
  Button,
  DialogModal,
  EmptyState,
  Field,
  InfoTooltip,
  Spinner,
  inputClass,
  useToast,
} from "@/components/ui";

interface Row {
  id: string;
  name: string;
  client: string;
  status: string;
  updatedAt: string;
  counts: {
    confirmed: number;
    unclear: number;
    missing: number;
    openQuestions: number;
    deliverables: number;
  } | null;
}

type StatusFilter = "all" | "approved" | "in_review" | "draft";
type SortBy = "updated" | "name" | "questions";

const STATUS_BADGE = {
  approved: { tone: "teal" as const, label: "Baseline approved" },
  in_review: { tone: "amber" as const, label: "In review" },
  draft: { tone: "neutral" as const, label: "Draft" },
};

export default function ProjectsPage() {
  return (
    <Suspense fallback={<div className="py-12 text-sm text-ink-3">Loading projects…</div>}>
      <ProjectsContent />
    </Suspense>
  );
}

function ProjectsContent() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { node, ok, error: fail } = useToast();

  const prefetchProject = useCallback(
    (projectId: string) => {
      const path = `/api/projects/${projectId}`;
      void queryClient.prefetchQuery({
        queryKey: [path],
        queryFn: () => api(path),
        staleTime: 30_000,
      });
      router.prefetch(`/app/projects/${projectId}`);
    },
    [queryClient, router],
  );

  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useQueryState("q", parseAsString.withDefault(""));
  const [debouncedQ] = useDebounce(q, 180);
  const [status, setStatus] = useQueryState(
    "status",
    parseAsStringLiteral(["all", "approved", "in_review", "draft"]).withDefault("all"),
  );
  const [view, setView] = useQueryState(
    "view",
    parseAsStringLiteral(["grid", "list"]).withDefault("grid"),
  );
  const [sortBy, setSortBy] = useState<SortBy>("updated");

  const [editing, setEditing] = useState<Row | null>(null);
  const [editName, setEditName] = useState("");
  const [editClient, setEditClient] = useState("");
  const [editStatus, setEditStatus] = useState<"draft" | "in_review" | "approved">("draft");
  const [deleting, setDeleting] = useState<Row | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    api<{ projects: Row[] }>("/api/projects")
      .then((r) => {
        if (active) {
          setRows(r.projects);
          setError(null);
        }
      })
      .catch((e) => {
        if (active) setError(e instanceof Error ? e.message : "Could not load projects.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const counts = useMemo(
    () => ({
      all: rows.length,
      approved: rows.filter((r) => r.status === "approved").length,
      in_review: rows.filter((r) => r.status === "in_review").length,
      draft: rows.filter((r) => r.status === "draft").length,
    }),
    [rows],
  );

  const filtered = useMemo(() => {
    const list = rows.filter((r) => {
      if (status !== "all" && r.status !== status) return false;
      if (!debouncedQ.trim()) return true;
      const s = debouncedQ.toLowerCase();
      return r.name.toLowerCase().includes(s) || r.client.toLowerCase().includes(s);
    });
    return [...list].sort((a, b) => {
      if (sortBy === "name") return a.name.localeCompare(b.name);
      if (sortBy === "questions") {
        return (b.counts?.openQuestions ?? 0) - (a.counts?.openQuestions ?? 0);
      }
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });
  }, [rows, status, debouncedQ, sortBy]);

  const openEdit = (p: Row) => {
    setEditing(p);
    setEditName(p.name);
    setEditClient(p.client);
    setEditStatus(
      p.status === "approved" || p.status === "in_review" ? p.status : "draft",
    );
  };

  const saveEdit = async () => {
    if (!editing || editName.trim().length < 2) return;
    setBusy(true);
    try {
      const res = await api<{ project: { name: string; client: string; status: string; updatedAt: string } }>(
        `/api/projects/${editing.id}`,
        {
          method: "PATCH",
          json: {
            name: editName.trim(),
            client: editClient.trim(),
            status: editStatus,
          },
        },
      );
      setRows((prev) =>
        prev.map((r) =>
          r.id === editing.id
            ? {
                ...r,
                name: res.project.name,
                client: res.project.client,
                status: res.project.status,
                updatedAt: res.project.updatedAt ?? new Date().toISOString(),
              }
            : r,
        ),
      );
      setEditing(null);
      ok("Project updated.");
    } catch (e) {
      fail(e instanceof ClientApiError ? e.message : "Could not update project.");
    } finally {
      setBusy(false);
    }
  };

  const quickStatus = async (p: Row, nextStatus: "draft" | "in_review" | "approved") => {
    setBusy(true);
    try {
      await api(`/api/projects/${p.id}`, {
        method: "PATCH",
        json: { status: nextStatus },
      });
      setRows((prev) =>
        prev.map((r) =>
          r.id === p.id
            ? { ...r, status: nextStatus, updatedAt: new Date().toISOString() }
            : r,
        ),
      );
      ok(`Status changed to ${nextStatus.replace("_", " ")}.`);
    } catch (e) {
      fail(e instanceof ClientApiError ? e.message : "Could not change status.");
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await api(`/api/projects/${deleting.id}`, { method: "DELETE" });
      setRows((prev) => prev.filter((r) => r.id !== deleting.id));
      setDeleting(null);
      ok("Project deleted.");
    } catch (e) {
      fail(e instanceof ClientApiError ? e.message : "Could not delete project.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {node}

      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-rule pb-5">
        <div>
          <div className="flex items-center gap-2">
            <span className="label text-ink-4">Workspace directory</span>
            <InfoTooltip label="Manage all client briefs, switch project statuses, rename or delete projects, and jump straight into requirements, questions, or baselines.">
              <button
                type="button"
                aria-label="About projects directory"
                className="inline-flex h-5 w-5 items-center justify-center rounded-full text-ink-4 hover:bg-surface-2 hover:text-ink"
              >
                <HelpCircle className="h-3.5 w-3.5" />
              </button>
            </InfoTooltip>
          </div>
          <h1 className="mt-2 font-display text-[clamp(1.75rem,3.2vw,2.35rem)] font-semibold leading-tight tracking-[-0.02em] text-ink">
            All projects
          </h1>
          <p className="mt-1 text-sm text-ink-3">
            Select a project to inspect requirements and deliverables, or use the menu on
            any card to edit, update status, or delete.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Segmented View Switcher */}
          <div className="inline-flex rounded-full border border-rule bg-surface p-1">
            {(
              [
                { id: "grid", label: "Grid", Icon: LayoutGrid },
                { id: "list", label: "List", Icon: List },
              ] as const
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => void setView(id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  view === id ? "bg-ink text-bg" : "text-ink-3 hover:text-ink"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <Link href="/app/projects/new">
            <Button>
              <Plus className="h-3.5 w-3.5" />
              New brief
            </Button>
          </Link>
        </div>
      </div>

      {/* 4-card interactive KPI filter strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {(
          [
            {
              key: "all" as const,
              label: "All Projects",
              count: counts.all,
              sub: "Total briefs",
              icon: FolderKanban,
              activeCls: "border-ink bg-surface shadow-[var(--shadow-sm)]",
              badgeCls: "bg-surface-2 text-ink",
            },
            {
              key: "approved" as const,
              label: "Approved",
              count: counts.approved,
              sub: "Baseline locked",
              icon: CheckCircle2,
              activeCls: "border-teal bg-teal-soft/50 shadow-[var(--shadow-sm)]",
              badgeCls: "bg-teal-soft text-teal",
            },
            {
              key: "in_review" as const,
              label: "In Review",
              count: counts.in_review,
              sub: "Active alignment",
              icon: Clock,
              activeCls: "border-amber bg-amber-soft/50 shadow-[var(--shadow-sm)]",
              badgeCls: "bg-amber-soft text-amber",
            },
            {
              key: "draft" as const,
              label: "Draft",
              count: counts.draft,
              sub: "Intake & extraction",
              icon: FileText,
              activeCls: "border-ink-4 bg-surface-2/70 shadow-[var(--shadow-sm)]",
              badgeCls: "bg-surface-2 text-ink-3",
            },
          ] as const
        ).map((card) => {
          const Icon = card.icon;
          const active = status === card.key;
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => void setStatus(card.key)}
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
                  {card.count}
                </span>
                <span className="text-xs text-ink-4">{card.sub}</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Search + Status Filter Chips + Sort */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rule bg-surface p-2.5">
        <div className="relative flex min-w-[220px] flex-1 items-center">
          <Search className="pointer-events-none absolute left-3 h-4 w-4 text-ink-4" />
          <input
            id="search"
            type="search"
            aria-label="Filter by project or client"
            value={q}
            onChange={(e) => void setQ(e.target.value)}
            className="w-full rounded-xl bg-transparent py-2 pl-9 pr-3 text-sm text-ink placeholder:text-ink-4 focus:outline-none"
            placeholder="Search projects or clients…"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 pr-1">
          <div className="flex flex-wrap gap-1">
            {(
              [
                ["all", "All"],
                ["approved", "Approved"],
                ["in_review", "In review"],
                ["draft", "Draft"],
              ] as [StatusFilter, string][]
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => void setStatus(val)}
                className={`rounded-lg px-2.5 py-1.5 text-[0.6875rem] font-semibold uppercase tracking-wider transition-colors ${
                  status === val
                    ? "bg-ink text-bg"
                    : "text-ink-3 hover:bg-surface-2 hover:text-ink"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <span className="hidden h-4 w-px bg-rule sm:inline-block" />

          <select
            aria-label="Sort projects"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortBy)}
            className="rounded-lg border border-rule bg-surface px-2.5 py-1.5 text-[0.6875rem] font-semibold uppercase tracking-wider text-ink-2 focus:border-teal focus:outline-none"
          >
            <option value="updated">Recently updated</option>
            <option value="name">Name (A–Z)</option>
            <option value="questions">Most open questions</option>
          </select>
        </div>
      </div>

      {/* Content */}
      <div>
        {loading ? (
          <div className="flex items-center gap-3 py-16 text-ink-3">
            <Spinner /> Loading projects…
          </div>
        ) : error ? (
          <EmptyState title="Could not load projects" body={error} code="ERR" />
        ) : filtered.length === 0 ? (
          <EmptyState
            title={rows.length ? "Nothing matches that filter" : "No projects yet"}
            body={
              rows.length
                ? "Try a different project, client name, or status filter."
                : "Create a project and paste the original client request. It will be stored exactly as written and used as the evidence source for everything that follows."
            }
            code={rows.length ? "00" : "NEW"}
            action={
              rows.length ? (
                <Button
                  variant="outline"
                  onClick={() => {
                    void setQ("");
                    void setStatus("all");
                  }}
                >
                  Reset filters
                </Button>
              ) : (
                <Link href="/app/projects/new">
                  <Button>Create your first brief</Button>
                </Link>
              )
            }
          />
        ) : view === "grid" ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((p) => {
              const c = p.counts ?? {
                confirmed: 0,
                unclear: 0,
                missing: 0,
                openQuestions: 0,
                deliverables: 0,
              };
              const total = c.confirmed + c.unclear + c.missing;
              const pctC = total ? (c.confirmed / total) * 100 : 0;
              const pctU = total ? (c.unclear / total) * 100 : 0;
              const pctM = total ? (c.missing / total) * 100 : 0;
              const badge =
                STATUS_BADGE[p.status as keyof typeof STATUS_BADGE] ?? STATUS_BADGE.draft;

              return (
                <div
                  key={p.id}
                  onMouseEnter={() => prefetchProject(p.id)}
                  onFocus={() => prefetchProject(p.id)}
                  className="group flex flex-col justify-between rounded-2xl border border-rule bg-surface p-5 shadow-[var(--shadow-sm)] transition-all duration-150 hover:border-rule-strong hover:shadow-[var(--shadow-md)]"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <Badge tone={badge.tone}>{badge.label}</Badge>
                      <div className="flex items-center gap-1">
                        <ProjectActionsMenu
                          project={p}
                          busy={busy}
                          onOpen={() => router.push(`/app/projects/${p.id}`)}
                          onEdit={() => openEdit(p)}
                          onStatus={(s) => void quickStatus(p, s)}
                          onDelete={() => setDeleting(p)}
                        />
                        <Link
                          href={`/app/projects/${p.id}`}
                          aria-label={`Open ${p.name}`}
                          className="flex h-7 w-7 items-center justify-center rounded-full border border-rule text-ink-3 transition-colors hover:border-teal hover:bg-teal hover:text-bg"
                        >
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </div>

                    <Link href={`/app/projects/${p.id}`} className="mt-4 block">
                      <h2 className="font-display text-xl font-semibold leading-snug text-ink transition-colors group-hover:text-teal">
                        {p.name}
                      </h2>
                    </Link>
                    <p className="mt-1 text-xs text-ink-4">
                      {p.client || "No client recorded"}
                    </p>
                  </div>

                  <div className="mt-6">
                    <div className="flex h-2 w-full overflow-hidden rounded-full bg-surface-2">
                      {total > 0 && (
                        <>
                          <div style={{ width: `${pctC}%` }} className="bg-teal" />
                          <div style={{ width: `${pctU}%` }} className="bg-amber" />
                          <div style={{ width: `${pctM}%` }} className="bg-coral" />
                        </>
                      )}
                    </div>

                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[0.6875rem] font-medium">
                      <span className="text-teal">{c.confirmed} confirmed</span>
                      <span className="text-amber">{c.unclear} unclear</span>
                      <span className="text-coral">{c.missing} missing</span>
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-rule pt-3 text-[0.6875rem] text-ink-4">
                      <span>
                        {c.openQuestions} open Q · {c.deliverables} deliverables
                      </span>
                      <span className="mono text-[0.625rem]">
                        {p.updatedAt.slice(0, 10)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-rule bg-surface shadow-[var(--shadow-sm)]">
            {filtered.map((p) => {
              const badge =
                STATUS_BADGE[p.status as keyof typeof STATUS_BADGE] ?? STATUS_BADGE.draft;
              return (
                <div
                  key={p.id}
                  onMouseEnter={() => prefetchProject(p.id)}
                  onFocus={() => prefetchProject(p.id)}
                  className="grid grid-cols-1 gap-4 border-b border-rule px-5 py-4 transition-colors last:border-b-0 hover:bg-surface-2/40 md:grid-cols-[1.5fr_1fr_auto] md:items-center"
                >
                  <div>
                    <Link
                      href={`/app/projects/${p.id}`}
                      className="font-display text-lg font-medium text-ink transition-colors hover:text-teal"
                    >
                      {p.name}
                    </Link>
                    <div className="mt-0.5 text-xs text-ink-4">
                      {p.client || "No client recorded"}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-x-5 gap-y-1 text-[0.6875rem] uppercase tracking-[0.1em]">
                    <span className="text-teal">
                      {p.counts?.confirmed ?? 0} confirmed
                    </span>
                    <span className="text-amber">{p.counts?.unclear ?? 0} unclear</span>
                    <span className="text-coral">{p.counts?.missing ?? 0} missing</span>
                    <span className="text-lavender">
                      {p.counts?.openQuestions ?? 0} open
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <Badge tone={badge.tone}>{badge.label}</Badge>
                    <span className="mono text-[0.625rem] text-ink-4">
                      {p.updatedAt.slice(0, 10)}
                    </span>
                    <ProjectActionsMenu
                      project={p}
                      busy={busy}
                      onOpen={() => router.push(`/app/projects/${p.id}`)}
                      onEdit={() => openEdit(p)}
                      onStatus={(s) => void quickStatus(p, s)}
                      onDelete={() => setDeleting(p)}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Edit Project Modal */}
      <DialogModal
        open={Boolean(editing)}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
        title="Edit project details"
        description="Rename the project, update the client name, or change its workflow status."
      >
        <div className="space-y-4">
          <Field label="Project name" htmlFor="ep-name">
            <input
              id="ep-name"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className={inputClass}
              placeholder="e.g. Acme Customer Portal"
            />
          </Field>
          <Field label="Client" htmlFor="ep-client">
            <input
              id="ep-client"
              value={editClient}
              onChange={(e) => setEditClient(e.target.value)}
              className={inputClass}
              placeholder="Client or stakeholder name"
            />
          </Field>
          <Field label="Status" htmlFor="ep-status">
            <select
              id="ep-status"
              value={editStatus}
              onChange={(e) =>
                setEditStatus(e.target.value as "draft" | "in_review" | "approved")
              }
              className={inputClass}
            >
              <option value="draft">Draft</option>
              <option value="in_review">In review</option>
              <option value="approved">Baseline approved</option>
            </select>
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button
              disabled={busy || editName.trim().length < 2}
              onClick={() => void saveEdit()}
            >
              {busy ? "Saving…" : "Save changes"}
            </Button>
          </div>
        </div>
      </DialogModal>

      {/* Delete Project Confirmation Modal */}
      <DialogModal
        open={Boolean(deleting)}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
        title="Delete project?"
        description={
          deleting
            ? `This will permanently delete "${deleting.name}" along with all requirements, questions, deliverables, briefs, and baselines.`
            : undefined
        }
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={() => setDeleting(null)}>
            Cancel
          </Button>
          <Button variant="danger" disabled={busy} onClick={() => void confirmDelete()}>
            {busy ? "Deleting…" : "Delete project"}
          </Button>
        </div>
      </DialogModal>
    </div>
  );
}

function ProjectActionsMenu({
  project,
  busy,
  onOpen,
  onEdit,
  onStatus,
  onDelete,
}: {
  project: Row;
  busy: boolean;
  onOpen: () => void;
  onEdit: () => void;
  onStatus: (s: "draft" | "in_review" | "approved") => void;
  onDelete: () => void;
}) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          disabled={busy}
          aria-label={`Actions for ${project.name}`}
          className="flex h-7 w-7 items-center justify-center rounded-full border border-rule bg-surface text-ink-3 transition-colors hover:border-ink-4 hover:text-ink disabled:opacity-40"
        >
          <MoreHorizontal className="h-3.5 w-3.5" />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={6}
          className="z-50 w-48 rounded-2xl border border-rule bg-surface p-1.5 shadow-[var(--shadow-lg)]"
        >
          <DropdownMenu.Item
            onSelect={onOpen}
            className="flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-ink-2 outline-none hover:bg-surface-2 hover:text-ink"
          >
            <ArrowUpRight className="h-3.5 w-3.5 text-ink-4" />
            Open workspace
          </DropdownMenu.Item>
          <DropdownMenu.Item
            onSelect={onEdit}
            className="flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-ink-2 outline-none hover:bg-surface-2 hover:text-ink"
          >
            <Pencil className="h-3.5 w-3.5 text-ink-4" />
            Edit details
          </DropdownMenu.Item>
          <DropdownMenu.Separator className="my-1 h-px bg-rule" />
          {(["draft", "in_review", "approved"] as const)
            .filter((s) => s !== project.status)
            .map((s) => (
              <DropdownMenu.Item
                key={s}
                onSelect={() => onStatus(s)}
                className="flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-ink-2 outline-none hover:bg-surface-2 hover:text-ink"
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-ink-4" />
                Mark as {s.replace("_", " ")}
              </DropdownMenu.Item>
            ))}
          <DropdownMenu.Separator className="my-1 h-px bg-rule" />
          <DropdownMenu.Item
            onSelect={onDelete}
            className="flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-coral outline-none hover:bg-coral-soft"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete project
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
