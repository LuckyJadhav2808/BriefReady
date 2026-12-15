"use client";

import { useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { parseAsString, parseAsStringLiteral, useQueryState } from "nuqs";
import { useDebounce } from "use-debounce";
import { Check, Pencil, Plus, Search, Sparkles, Trash2 } from "lucide-react";
import { api, ClientApiError, CLASS_META } from "@/lib/client";
import {
  Badge,
  Button,
  EmptyState,
  Field,
  Spinner,
  inputClass,
  textareaClass,
  useToast,
} from "@/components/ui";
import { useProject } from "@/lib/use-project";
import { locateSpan, verifySpan } from "@/lib/ai/extract";
import type { Requirement, SourceRequest } from "@/db/schema";

type Filter = "all" | "confirmed" | "unclear" | "missing";

const PRIORITIES = ["critical", "high", "medium", "low"] as const;
const CATEGORIES = [
  "objective",
  "deliverable",
  "feature",
  "functional",
  "non_functional",
  "constraint",
  "deadline",
  "budget",
  "responsibility",
  "platform",
  "technical",
  "dependency",
  "general",
] as const;

interface Segment {
  start: number;
  end: number;
  reqId: string;
  classification: string;
}

interface HighlightSlice {
  text: string;
  matches: Segment[];
}

export default function EvidencePage() {
  const { id } = useParams<{ id: string }>();
  const { data, loading, error, reload } = useProject(id);
  const { node, ok, error: fail } = useToast();

  const [selected, setSelected] = useQueryState("req", parseAsString);
  const [filter, setFilter] = useQueryState(
    "status",
    parseAsStringLiteral(["all", "confirmed", "unclear", "missing"]).withDefault("all"),
  );
  const [query, setQuery] = useQueryState("q", parseAsString.withDefault(""));
  const [debouncedQuery] = useDebounce(query, 200);
  const [editing, setEditing] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [draftSpan, setDraftSpan] = useState("");
  const [selectionQuote, setSelectionQuote] = useState("");
  const [sourceIndex, setSourceIndex] = useState(0);
  const [busy, setBusy] = useState(false);

  const selectAndScroll = (reqId: string, target: "source" | "req") => {
    void setSelected(reqId);
    requestAnimationFrame(() => {
      if (target === "source") {
        const el =
          document.querySelector(`[data-span-reqs*="${reqId}"]`) ??
          document.querySelector(`[data-span-req="${reqId}"]`);
        el?.scrollIntoView({ behavior: "smooth", block: "center" });
      } else {
        document
          .querySelector(`[data-req-id="${reqId}"]`)
          ?.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    });
  };

  const sources = useMemo(() => (data?.sources ?? []) as SourceRequest[], [data]);
  const activeSource = sources[sourceIndex] ?? sources[0];
  const requirements = useMemo(() => data?.requirements ?? [], [data]);

  const visible = requirements.filter((r) => {
    if (filter !== "all" && r.classification !== filter) return false;
    if (!debouncedQuery.trim()) return true;
    const q = debouncedQuery.toLowerCase();
    return (
      r.title.toLowerCase().includes(q) ||
      r.description.toLowerCase().includes(q) ||
      r.category.toLowerCase().includes(q) ||
      (r.sourceSpan ?? "").toLowerCase().includes(q)
    );
  });

  const segments = useMemo<Segment[]>(() => {
    if (!activeSource) return [];
    return requirements
      .filter((r) =>
        verifySpan(activeSource.content, r.sourceSpan, r.sourceStart, r.sourceEnd),
      )
      .map((r) => ({
        start: r.sourceStart!,
        end: r.sourceEnd!,
        reqId: r.id,
        classification: r.classification,
      }))
      .sort((a, b) => a.start - b.start || a.end - b.end);
  }, [activeSource, requirements]);

  // Sweep-line partitioning so overlapping spans remain clickable & scrollable
  const highlighted = useMemo<HighlightSlice[]>(() => {
    if (!activeSource) return [];
    const content = activeSource.content;
    if (segments.length === 0) {
      return [{ text: content, matches: [] }];
    }

    const bounds = new Set<number>([0, content.length]);
    for (const s of segments) {
      if (s.start >= 0 && s.start <= content.length) bounds.add(s.start);
      if (s.end >= 0 && s.end <= content.length) bounds.add(s.end);
    }
    const sortedBounds = [...bounds].sort((a, b) => a - b);

    const out: HighlightSlice[] = [];
    for (let i = 0; i < sortedBounds.length - 1; i++) {
      const a = sortedBounds[i];
      const b = sortedBounds[i + 1];
      if (a >= b) continue;
      const matches = segments.filter((s) => s.start <= a && s.end >= b);
      out.push({ text: content.slice(a, b), matches });
    }
    return out;
  }, [activeSource, segments]);

  /* ---------------- actions ---------------- */

  const patch = async (rid: string, body: Record<string, unknown>, message: string) => {
    setBusy(true);
    try {
      await api(`/api/projects/${id}/requirements/${rid}`, { method: "PATCH", json: body });
      await reload();
      ok(message);
      return true;
    } catch (e) {
      fail(e instanceof ClientApiError ? e.message : "Could not save that change.");
      return false;
    } finally {
      setBusy(false);
    }
  };

  const remove = async (rid: string) => {
    setBusy(true);
    try {
      await api(`/api/projects/${id}/requirements/${rid}`, { method: "DELETE" });
      await reload();
      ok("Requirement deleted.");
    } catch (e) {
      fail(e instanceof ClientApiError ? e.message : "Could not delete.");
    } finally {
      setBusy(false);
    }
  };

  const rerun = async () => {
    setBusy(true);
    try {
      await api(`/api/projects/${id}/analyze`, { method: "POST", json: {} });
      await reload();
      ok("Re-analysed. Machine-generated items were refreshed; your edits were kept.");
    } catch (e) {
      fail(e instanceof ClientApiError ? e.message : "Analysis failed.");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-3 py-16 text-ink-3">
        <Spinner /> Loading the ledger…
      </div>
    );
  }
  if (error || !data) {
    return <EmptyState title="Could not load the ledger" body={error ?? ""} code="ERR" />;
  }

  const counts = {
    confirmed: requirements.filter((r) => r.classification === "confirmed").length,
    unclear: requirements.filter((r) => r.classification === "unclear").length,
    missing: requirements.filter((r) => r.classification === "missing").length,
    reviewed: requirements.filter((r) => r.reviewState === "reviewed").length,
  };

  const handleSourceMouseUp = () => {
    const text = window.getSelection()?.toString().trim() ?? "";
    if (text.length >= 8 && activeSource && locateSpan(activeSource.content, text)) {
      setSelectionQuote(text);
    } else if (!text) {
      setSelectionQuote("");
    }
  };

  return (
    <div className="space-y-4">
      {node}

      {/* Unified Compact Header + Filter/Search Bar */}
      <section className="no-print rounded-2xl border border-rule bg-surface px-4 py-4 shadow-[var(--shadow-sm)] sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-xl font-semibold tracking-tight text-ink sm:text-2xl">
              Requirements
            </h1>
            <p className="mt-0.5 text-xs text-ink-3 sm:text-sm">
              Click highlighted text above to inspect a requirement, or highlight any phrase to add one.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={rerun} disabled={busy}>
              <Sparkles className="h-3.5 w-3.5" />
              <span>Re-extract</span>
            </Button>
            <Button
              onClick={() => {
                setDraftSpan("");
                setCreating((v) => !v);
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{creating ? "Cancel" : "Add requirement"}</span>
            </Button>
          </div>
        </div>

        {/* Single-Row Status Filter Tabs + Inline Search */}
        <div className="mt-3.5 flex flex-col gap-2.5 border-t border-rule pt-3 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { key: "all", label: "All", count: requirements.length, dot: "" },
                { key: "confirmed", label: "Confirmed", count: counts.confirmed, dot: "bg-teal" },
                { key: "unclear", label: "Unclear", count: counts.unclear, dot: "bg-amber" },
                { key: "missing", label: "Missing", count: counts.missing, dot: "bg-coral" },
              ] as const
            ).map((tab) => {
              const active = filter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => void setFilter(tab.key)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? "border-ink bg-ink text-bg"
                      : "border-rule bg-bg text-ink-3 hover:border-ink-4 hover:text-ink"
                  }`}
                >
                  {tab.dot && (
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${active ? "bg-bg" : tab.dot}`}
                    />
                  )}
                  <span>{tab.label}</span>
                  <span
                    className={`mono text-[0.6875rem] ${
                      active ? "text-bg/80" : "text-ink-4"
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
            {requirements.length > 0 && (
              <span className="ml-1 hidden text-[0.6875rem] text-ink-4 sm:inline">
                · {counts.reviewed}/{requirements.length} reviewed
              </span>
            )}
          </div>

          <div className="relative w-full md:w-64">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-4" />
            <input
              id="ev-search"
              type="search"
              value={query}
              onChange={(e) => void setQuery(e.target.value)}
              aria-label="Search requirements"
              className="w-full rounded-lg border border-rule bg-bg py-1.5 pl-8 pr-3 text-xs text-ink placeholder:text-ink-4 focus:border-teal focus:outline-none"
              placeholder="Search requirements…"
            />
          </div>
        </div>
      </section>

      {creating && (
        <CreateForm
          projectId={id}
          sources={sources}
          initialSpan={draftSpan}
          onDone={async (verified) => {
            setCreating(false);
            setDraftSpan("");
            await reload();
            if (verified !== false) ok("Requirement added.");
          }}
          onCancel={() => {
            setCreating(false);
            setDraftSpan("");
          }}
          onError={(m) => fail(m)}
        />
      )}

      {/* Stacked Full-Width Layout: Client Request Above -> Extracted Requirements Below */}
      <div className="space-y-5">
        {/* TOP — Original Client Request (full width, natural reading) */}
        <section className="min-w-0 rounded-2xl border border-rule bg-surface p-5 shadow-[var(--shadow-sm)]">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-rule pb-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="label text-ink-4">Client request</span>
              {sources.length > 1 && (
                <select
                  aria-label="Select source document"
                  value={sourceIndex}
                  onChange={(e) => {
                    setSourceIndex(Number(e.target.value));
                    setSelectionQuote("");
                  }}
                  className="rounded-lg border border-rule bg-surface-2 px-2 py-0.5 text-[0.6875rem] font-medium text-ink-2 focus:border-teal focus:outline-none"
                >
                  {sources.map((s, idx) => (
                    <option key={s.id} value={idx}>
                      {s.label || `Source ${idx + 1}`}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div className="flex items-center gap-3 text-[0.6875rem] text-ink-3">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-teal" /> Confirmed
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-amber" /> Unclear
              </span>
            </div>
          </div>

          {selectionQuote && (
            <div className="no-print mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-teal/35 bg-teal-soft px-3.5 py-2 text-xs">
              <span className="truncate font-mono text-ink-2">
                Selected: “{selectionQuote.slice(0, 60)}
                {selectionQuote.length > 60 ? "…" : ""}”
              </span>
              <button
                type="button"
                onClick={() => {
                  setDraftSpan(selectionQuote);
                  setCreating(true);
                  setSelectionQuote("");
                }}
                className="shrink-0 rounded-lg bg-ink px-2.5 py-1 text-[0.6875rem] font-semibold text-bg"
              >
                + Add as requirement
              </button>
            </div>
          )}

          {!activeSource ? (
            <EmptyState
              title="No source text"
              body="Add the original client request before extracting evidence."
              code="SRC"
            />
          ) : (
            <div
              onMouseUp={handleSourceMouseUp}
              className="max-h-72 overflow-y-auto rounded-xl border border-rule border-l-4 border-l-teal bg-bg px-5 py-4"
            >
              <p className="whitespace-pre-wrap font-mono text-[0.875rem] leading-[1.9] text-ink-2">
                {highlighted.map((slice, i) => {
                  if (slice.matches.length === 0) {
                    return <span key={i}>{slice.text}</span>;
                  }
                  const activeMatch =
                    slice.matches.find((m) => m.reqId === selected) ?? slice.matches[0];
                  const isSelected = slice.matches.some((m) => m.reqId === selected);
                  return (
                    <button
                      key={i}
                      type="button"
                      data-span-req={activeMatch.reqId}
                      data-span-reqs={slice.matches.map((m) => m.reqId).join(",")}
                      onClick={() => selectAndScroll(activeMatch.reqId, "req")}
                      className={`rounded px-0.5 text-left transition-colors ${
                        isSelected
                          ? "bg-ink text-bg"
                          : activeMatch.classification === "unclear"
                            ? "bg-amber-soft text-amber underline decoration-amber/50 decoration-dotted underline-offset-4 hover:bg-amber/20"
                            : "bg-teal-soft text-teal underline decoration-teal/50 decoration-dotted underline-offset-4 hover:bg-teal/20"
                      }`}
                      title={
                        slice.matches.length > 1
                          ? `Linked to ${slice.matches.length} requirements — click to inspect`
                          : "Jump to requirement"
                      }
                    >
                      {slice.text}
                    </button>
                  );
                })}
              </p>
            </div>
          )}
        </section>

        {/* BOTTOM — Extracted Requirements (full width, natural flow) */}
        <section className="min-w-0 rounded-2xl border border-rule bg-surface p-5 shadow-[var(--shadow-sm)]">
          <div className="mb-3 flex items-center justify-between border-b border-rule pb-3">
            <span className="label text-ink-4">
              {visible.length} of {requirements.length} requirements
            </span>
            <span className="text-[0.6875rem] text-ink-4">
              Click any item to locate quote
            </span>
          </div>

          {visible.length === 0 ? (
            <EmptyState
              title="Nothing matches"
              body={
                requirements.length
                  ? "Adjust the filter or search term."
                  : "Run the analysis to extract requirements from the source document."
              }
              code="00"
              action={
                requirements.length ? undefined : (
                  <Button onClick={rerun} disabled={busy}>
                    Run analysis
                  </Button>
                )
              }
            />
          ) : (
            <ul className="space-y-3">
              {visible.map((r) => (
                <RequirementRow
                  key={r.id}
                  r={r}
                  sources={sources}
                  selected={selected === r.id}
                  editing={editing === r.id}
                  busy={busy}
                  onSelect={() => selectAndScroll(r.id, "source")}
                  onEdit={() => setEditing(editing === r.id ? null : r.id)}
                  onDelete={() => void remove(r.id)}
                  onSave={async (body) => {
                    const okSave = await patch(r.id, body, "Requirement updated.");
                    if (okSave) setEditing(null);
                  }}
                  onReview={() =>
                    void patch(
                      r.id,
                      {
                        reviewState:
                          r.reviewState === "reviewed" ? "unreviewed" : "reviewed",
                      },
                      r.reviewState === "reviewed"
                        ? "Marked as needing review."
                        : "Marked as reviewed.",
                    )
                  }
                  onClassify={(c) =>
                    void patch(r.id, { classification: c }, "Classification updated.")
                  }
                />
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

/* ================================================================
   Row
   ================================================================ */

function RequirementRow({
  r,
  sources,
  selected,
  editing,
  busy,
  onSelect,
  onEdit,
  onDelete,
  onSave,
  onReview,
  onClassify,
}: {
  r: Requirement;
  sources: SourceRequest[];
  selected: boolean;
  editing: boolean;
  busy: boolean;
  onSelect: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onSave: (body: Record<string, unknown>) => Promise<void>;
  onReview: () => void;
  onClassify: (c: "confirmed" | "unclear" | "missing") => void;
}) {
  const [title, setTitle] = useState(r.title);
  const [description, setDescription] = useState(r.description);
  const [priority, setPriority] = useState(r.priority);
  const [category, setCategory] = useState(r.category);
  const [span, setSpan] = useState(r.sourceSpan ?? "");
  const [confirmDelete, setConfirmDelete] = useState(false);

  const meta = CLASS_META[r.classification as keyof typeof CLASS_META];
  const verified = r.sourceSpan && r.sourceStart != null && r.sourceEnd != null;

  const spanTrimmed = span.trim();
  const editSpanMatch = useMemo(() => {
    if (!spanTrimmed) return null;
    for (const s of sources) {
      const hit = locateSpan(s.content, spanTrimmed);
      if (hit) return hit;
    }
    return null;
  }, [sources, spanTrimmed]);

  return (
    <li
      data-req-id={r.id}
      className={`min-w-0 overflow-hidden rounded-xl border border-rule bg-bg p-4 transition-all ${
        selected ? "border-teal ring-1 ring-teal" : "hover:border-rule-strong"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <button type="button" onClick={onSelect} className="min-w-0 flex-1 text-left">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`rounded-full border px-2 py-0.5 text-[0.625rem] font-semibold uppercase tracking-wider ${meta.className}`}
            >
              {meta.badge}
            </span>
            {(r.priority === "critical" || r.priority === "high") && (
              <Badge tone={r.priority === "critical" ? "coral" : "amber"}>
                {r.priority}
              </Badge>
            )}
            <span className="text-[0.6875rem] capitalize text-ink-4">
              · {r.category.replace(/_/g, " ")}
            </span>
            {r.origin === "user" && (
              <span className="text-[0.6875rem] text-lavender">· Edited</span>
            )}
          </div>
          <div className="mt-1.5 font-display text-base font-semibold leading-snug text-ink">
            {r.title}
          </div>
          <p className="mt-1 text-xs leading-relaxed text-ink-3 sm:text-sm">
            {r.description}
          </p>
        </button>

        <div className="flex shrink-0 items-center gap-1 no-print">
          <button
            type="button"
            onClick={onReview}
            title={r.reviewState === "reviewed" ? "Reviewed (click to undo)" : "Mark reviewed"}
            aria-label={r.reviewState === "reviewed" ? "Undo review" : "Mark reviewed"}
            className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border transition-colors ${
              r.reviewState === "reviewed"
                ? "border-teal/40 bg-teal-soft text-teal"
                : "border-rule bg-surface text-ink-3 hover:border-teal hover:text-teal"
            }`}
          >
            <Check className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setTitle(r.title);
              setDescription(r.description);
              setPriority(r.priority);
              setCategory(r.category);
              setSpan(r.sourceSpan ?? "");
              onEdit();
            }}
            title={editing ? "Close editor" : "Edit requirement"}
            aria-label={editing ? "Close editor" : "Edit requirement"}
            className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border transition-colors ${
              editing
                ? "border-ink bg-ink text-bg"
                : "border-rule bg-surface text-ink-3 hover:border-ink hover:text-ink"
            }`}
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          {confirmDelete ? (
            <div className="inline-flex items-center gap-1 rounded-lg border border-coral/40 bg-coral-soft/60 px-2 py-1">
              <button
                type="button"
                onClick={onDelete}
                disabled={busy}
                className="text-[0.625rem] font-bold uppercase text-coral hover:underline"
              >
                Delete
              </button>
              <span className="text-ink-4">/</span>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="text-[0.625rem] font-semibold uppercase text-ink-3 hover:text-ink"
              >
                No
              </button>
            </div>
          ) : (
            <button
              type="button"
              aria-label="Delete requirement"
              title="Delete requirement"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-rule bg-surface text-ink-3 hover:border-coral hover:text-coral"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Clean Evidence Quote + Quick Status Bar */}
      <div className="mt-3 flex flex-col gap-2.5 border-t border-rule/70 pt-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1">
          {r.sourceSpan ? (
            <p className="truncate font-mono text-[0.75rem] italic text-ink-3" title={`“${r.sourceSpan}”`}>
              <span className={verified ? "text-teal" : "text-amber"}>
                {verified ? "✓" : "⚠"}
              </span>{" "}
              “{r.sourceSpan}”
            </p>
          ) : (
            <p className="text-[0.75rem] text-ink-4">
              {r.classification === "missing"
                ? "Not mentioned in client request"
                : "Needs client clarification"}
            </p>
          )}
        </div>

        <div className="inline-flex shrink-0 rounded-lg border border-rule bg-surface p-0.5 no-print">
          {(["confirmed", "unclear", "missing"] as const).map((c) => {
            const isCurr = c === r.classification;
            const activeCls =
              c === "confirmed"
                ? "bg-teal-soft text-teal font-semibold"
                : c === "unclear"
                  ? "bg-amber-soft text-amber font-semibold"
                  : "bg-coral-soft text-coral font-semibold";
            return (
              <button
                key={c}
                type="button"
                disabled={busy || isCurr}
                onClick={() => onClassify(c)}
                className={`rounded-md px-2 py-0.5 text-[0.625rem] capitalize transition-colors ${
                  isCurr ? activeCls : "text-ink-4 hover:text-ink"
                }`}
              >
                {c}
              </button>
            );
          })}
        </div>
      </div>

      {editing && (
        <div className="mt-4 space-y-3 border-t border-rule pt-4 no-print">
          <Field label="Title" htmlFor={`t-${r.id}`}>
            <input
              id={`t-${r.id}`}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className={inputClass}
            />
          </Field>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Priority" htmlFor={`p-${r.id}`}>
              <select
                id={`p-${r.id}`}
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
            <Field label="Category" htmlFor={`c-${r.id}`}>
              <select
                id={`c-${r.id}`}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className={inputClass}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c.replace(/_/g, " ")}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <Field label="Description" htmlFor={`d-${r.id}`}>
            <textarea
              id={`d-${r.id}`}
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className={textareaClass}
            />
          </Field>

          <Field
            label="Supporting quotation (optional)"
            htmlFor={`s-${r.id}`}
            hint="Leave blank to remove evidence, or paste a verbatim quote from the client request."
          >
            <textarea
              id={`s-${r.id}`}
              rows={2}
              value={span}
              onChange={(e) => setSpan(e.target.value)}
              className={`${textareaClass} font-mono text-xs`}
            />
            {spanTrimmed.length > 0 && (
              <div className="mt-1">
                <span
                  className={`mono rounded-full px-2 py-0.5 text-[0.625rem] font-semibold ${
                    editSpanMatch ? "bg-teal-soft text-teal" : "bg-amber-soft text-amber"
                  }`}
                >
                  {editSpanMatch
                    ? "✓ Verbatim match in source"
                    : "⚠ Not found verbatim in source (min 8 chars)"}
                </span>
              </div>
            )}
          </Field>

          <div className="flex gap-2">
            <Button
              disabled={
                busy ||
                title.trim().length < 2 ||
                (spanTrimmed.length > 0 && !editSpanMatch)
              }
              onClick={() =>
                void onSave({
                  title: title.trim(),
                  description: description.trim(),
                  priority,
                  category,
                  sourceSpan: spanTrimmed ? spanTrimmed : null,
                })
              }
            >
              Save changes
            </Button>
            <Button variant="ghost" onClick={onEdit}>
              Cancel
            </Button>
          </div>
          <p className="text-[0.6875rem] text-ink-4">
            Editing marks this record as authored by you — it will no longer be presented
            as a verbatim client statement.
          </p>
        </div>
      )}
    </li>
  );
}

/* ================================================================
   Manual creation
   ================================================================ */

function CreateForm({
  projectId,
  sources,
  initialSpan = "",
  onDone,
  onCancel,
  onError,
}: {
  projectId: string;
  sources: SourceRequest[];
  initialSpan?: string;
  onDone: (verified?: boolean) => void;
  onCancel: () => void;
  onError: (m: string) => void;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [classification, setClassification] = useState<"confirmed" | "unclear" | "missing">(
    initialSpan ? "confirmed" : "unclear",
  );
  const [priority, setPriority] = useState<(typeof PRIORITIES)[number]>("medium");
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>("general");
  const [span, setSpan] = useState(initialSpan);
  const [busy, setBusy] = useState(false);

  const spanTrimmed = span.trim();
  const liveVerified = useMemo(() => {
    if (!spanTrimmed) return false;
    return sources.some((s) => Boolean(locateSpan(s.content, spanTrimmed)));
  }, [sources, spanTrimmed]);

  const submit = async () => {
    setBusy(true);
    try {
      const res = await api<{ evidenceVerified: boolean }>(
        `/api/projects/${projectId}/requirements`,
        {
          json: {
            title,
            description,
            classification,
            priority,
            category,
            sourceSpan: classification === "missing" ? null : span || null,
          },
        },
      );
      const unverified =
        classification !== "missing" && Boolean(span) && !res.evidenceVerified;
      if (unverified) {
        onError(
          "Saved, but that quotation was not found in the source — no evidence recorded.",
        );
      }
      onDone(!unverified);
    } catch (e) {
      onError(e instanceof ClientApiError ? e.message : "Could not create the requirement.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="no-print rounded-2xl border border-teal/35 bg-surface p-6 shadow-[var(--shadow-sm)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="label text-teal">New requirement</div>
        {classification !== "missing" && spanTrimmed.length > 0 && (
          <span
            className={`mono rounded-full px-2.5 py-0.5 text-[0.625rem] font-semibold ${
              liveVerified ? "bg-teal-soft text-teal" : "bg-amber-soft text-amber"
            }`}
          >
            {liveVerified ? "✓ Exact match in source" : "⚠ Not found verbatim in source"}
          </span>
        )}
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <Field label="Title" htmlFor="nr-title">
          <input
            id="nr-title"
            maxLength={160}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className={inputClass}
            placeholder="What must be true"
          />
          {title.trim().length > 0 && title.trim().length < 2 && (
            <p className="mt-1 text-xs text-amber">Title must be at least 2 characters.</p>
          )}
        </Field>
        <Field label="Classification" htmlFor="nr-class">
          <select
            id="nr-class"
            value={classification}
            onChange={(e) => setClassification(e.target.value as typeof classification)}
            className={inputClass}
          >
            <option value="confirmed">Confirmed — client said it</option>
            <option value="unclear">Unclear — mentioned but vague</option>
            <option value="missing">Missing — not in the request</option>
          </select>
        </Field>
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <Field label="Priority" htmlFor="nr-priority">
          <select
            id="nr-priority"
            value={priority}
            onChange={(e) => setPriority(e.target.value as typeof priority)}
            className={inputClass}
          >
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Category" htmlFor="nr-category">
          <select
            id="nr-category"
            value={category}
            onChange={(e) => setCategory(e.target.value as typeof category)}
            className={inputClass}
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c.replace(/_/g, " ")}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div className="mt-4 grid gap-4">
        <Field label="Description" htmlFor="nr-desc">
          <textarea
            id="nr-desc"
            rows={2}
            maxLength={600}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className={textareaClass}
            placeholder="Plain-language statement of the requirement"
          />
        </Field>
        {classification !== "missing" && (
          <Field
            label="Supporting quotation"
            htmlFor="nr-span"
            hint={
              sources.length > 0
                ? "Must appear verbatim in the original request. Leave blank to save without evidence."
                : "No source document available yet."
            }
          >
            <textarea
              id="nr-span"
              rows={2}
              maxLength={4000}
              value={span}
              onChange={(e) => setSpan(e.target.value)}
              className={`${textareaClass} font-mono text-xs`}
              placeholder="Paste the exact phrase from the client request"
              disabled={sources.length === 0}
            />
          </Field>
        )}
      </div>
      <div className="mt-4 flex gap-2">
        <Button onClick={submit} disabled={busy || title.trim().length < 2}>
          {busy ? "Saving…" : "Add to ledger"}
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
