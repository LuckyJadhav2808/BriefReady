"use client";

import { useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { parseAsString, parseAsStringLiteral, useQueryState } from "nuqs";
import { useDebounce } from "use-debounce";
import { Pencil, Search, Sparkles, Trash2 } from "lucide-react";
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
    <div className="space-y-6">
      {node}

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="label text-ink-4">Requirements &amp; Evidence</div>
          <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink">
            Source ↔ Requirement Traceability
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-ink-3">
            Click any highlighted phrase on the left to jump to its requirement, or select
            any text in the request to turn it into a verified requirement.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 no-print">
          <Button variant="outline" onClick={rerun} disabled={busy}>
            <Sparkles className="h-3.5 w-3.5" />
            <span>Re-run AI extraction</span>
          </Button>
          <Button
            onClick={() => {
              setDraftSpan("");
              setCreating((v) => !v);
            }}
          >
            {creating ? "Cancel" : "+ Add requirement"}
          </Button>
        </div>
      </div>

      {/* Interactive KPI Filter Cards */}
      <section className="no-print grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {(
          [
            {
              key: "all",
              label: "All Requirements",
              count: requirements.length,
              sub: `${counts.reviewed} marked reviewed`,
              cls: "border-rule bg-surface text-ink",
            },
            {
              key: "confirmed",
              label: "Confirmed",
              count: counts.confirmed,
              sub: "Explicitly stated by client",
              cls: "border-teal/30 bg-teal-soft text-teal",
            },
            {
              key: "unclear",
              label: "Unclear",
              count: counts.unclear,
              sub: "Mentioned, needs clarity",
              cls: "border-amber/30 bg-amber-soft text-amber",
            },
            {
              key: "missing",
              label: "Missing",
              count: counts.missing,
              sub: "Absent from request",
              cls: "border-coral/30 bg-coral-soft text-coral",
            },
          ] as const
        ).map((card) => {
          const active = filter === card.key;
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => void setFilter(card.key)}
              className={`rounded-2xl border px-4 py-3.5 text-left transition-all ${
                card.cls
              } ${
                active
                  ? "ring-2 ring-ink shadow-[var(--shadow-sm)]"
                  : "opacity-85 hover:opacity-100"
              }`}
            >
              <div className="flex items-baseline justify-between">
                <span className="font-display text-2xl font-semibold leading-none text-ink">
                  {card.count}
                </span>
                {active && card.key !== "all" && (
                  <span className="text-[0.625rem] font-semibold uppercase tracking-wider text-ink-3">
                    Filtered
                  </span>
                )}
              </div>
              <div className="mt-1.5 text-xs font-semibold text-ink">{card.label}</div>
              <div className="mt-0.5 text-[0.6875rem] text-ink-3">{card.sub}</div>
            </button>
          );
        })}
      </section>

      {/* unified search bar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rule bg-surface p-2.5">
        <div className="relative flex min-w-[220px] flex-1 items-center">
          <Search className="pointer-events-none absolute left-3 h-4 w-4 text-ink-4" />
          <input
            id="ev-search"
            type="search"
            value={query}
            onChange={(e) => void setQuery(e.target.value)}
            aria-label="Search requirements"
            className="w-full rounded-xl bg-transparent py-2 pl-9 pr-3 text-sm text-ink placeholder:text-ink-4 focus:outline-none"
            placeholder="Search title, description, category, or quoted span…"
          />
        </div>
        <span className="mono pr-2 text-xs text-ink-4">
          {visible.length} of {requirements.length} shown
        </span>
      </div>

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

      {/* side-by-side dynamic referencing: source spans <-> extracted requirements */}
      <div className="grid gap-5 lg:grid-cols-2">
        {/* LEFT — source document (verified spans + select-to-create) */}
        <div className="rounded-2xl border border-rule bg-surface p-5 shadow-[var(--shadow-sm)] md:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-rule pb-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="label text-ink-4">Original client request</span>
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
                + Create requirement from quote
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
              className="max-h-[52vh] overflow-y-auto pr-2 lg:max-h-[68vh]"
            >
              <p className="whitespace-pre-wrap font-mono text-[0.875rem] leading-[2.1] text-ink-2">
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
                          : "Show the requirement this supports"
                      }
                    >
                      {slice.text}
                    </button>
                  );
                })}
              </p>
              <div className="mt-5 border-t border-rule pt-4 text-[0.6875rem] leading-relaxed text-ink-4">
                Highlighted spans were matched character-for-character against this text.
                Unverified quotations are rejected rather than displayed as evidence.
              </div>
            </div>
          )}
        </div>

        {/* RIGHT — requirements */}
        <div className="rounded-2xl border border-rule bg-surface p-5 shadow-[var(--shadow-sm)] md:p-6">
          <div className="label mb-4 flex items-center justify-between text-ink-4">
            <span>Extracted requirements</span>
            <span className="mono normal-case tracking-normal">
              {counts.confirmed} / {counts.unclear} / {counts.missing}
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
            <ul className="max-h-[54vh] space-y-2.5 overflow-y-auto pr-1 lg:max-h-[70vh]">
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
        </div>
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
      className={`rounded-xl border border-rule bg-bg p-4 transition-all ${
        selected ? "border-teal ring-1 ring-teal" : "hover:border-rule-strong"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <button type="button" onClick={onSelect} className="min-w-0 flex-1 text-left">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[0.625rem] font-semibold uppercase tracking-[0.08em] ${meta.className}`}
            >
              {meta.badge}
            </span>
            <Badge
              tone={
                r.priority === "critical"
                  ? "coral"
                  : r.priority === "high"
                    ? "amber"
                    : r.priority === "low"
                      ? "neutral"
                      : "lavender"
              }
            >
              {r.priority}
            </Badge>
            {r.origin === "user" && <Badge tone="lavender">Your edit</Badge>}
            {r.reviewState === "reviewed" && <Badge tone="teal">Reviewed</Badge>}
          </div>
          <div className="mt-2 font-display text-base font-semibold leading-snug text-ink">
            {r.title}
          </div>
          <p className="mt-1 text-sm leading-relaxed text-ink-3">{r.description}</p>
        </button>

        <div className="flex shrink-0 items-center gap-1 no-print">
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
            className="inline-flex items-center gap-1 rounded-lg border border-rule bg-surface px-2.5 py-1 text-[0.625rem] font-semibold uppercase tracking-wider text-ink-3 hover:border-ink hover:text-ink"
          >
            <Pencil className="h-3 w-3" />
            {editing ? "Close" : "Edit"}
          </button>
          <button
            type="button"
            onClick={onReview}
            className="rounded-lg border border-rule bg-surface px-2.5 py-1 text-[0.625rem] font-semibold uppercase tracking-wider text-ink-3 hover:border-teal hover:text-teal"
          >
            {r.reviewState === "reviewed" ? "Undo" : "Review"}
          </button>
          {confirmDelete ? (
            <div className="inline-flex items-center gap-1 rounded-lg border border-coral/40 bg-coral-soft/60 px-2 py-1">
              <button
                type="button"
                onClick={onDelete}
                disabled={busy}
                className="text-[0.625rem] font-bold uppercase text-coral hover:underline"
              >
                Confirm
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
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center justify-center rounded-lg border border-rule bg-surface p-1.5 text-ink-3 hover:border-coral hover:text-coral"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {/* evidence */}
      <div className="mt-3 border-l-2 border-rule pl-3">
        {r.sourceSpan ? (
          <>
            <div className="mono text-[0.625rem] uppercase tracking-wider text-teal">
              evidence · span[{r.sourceStart}..{r.sourceEnd}]{" "}
              {verified ? "✓ verified" : "⚠ check"}
            </div>
            <p className="mt-1 font-mono text-xs italic leading-relaxed text-ink-2">
              “{r.sourceSpan}”
            </p>
          </>
        ) : (
          <div className="mono text-[0.625rem] uppercase tracking-wider text-coral">
            {r.classification === "missing"
              ? "no source span — absent from the request"
              : "unverified — flagged for human review"}
          </div>
        )}
      </div>

      <div className="mt-3.5 flex flex-wrap items-center gap-1.5 no-print">
        <span className="mr-1 text-[0.6875rem] font-medium text-ink-4">Status:</span>
        {(["confirmed", "unclear", "missing"] as const).map((c) => {
          const isCurr = c === r.classification;
          const activeCls =
            c === "confirmed"
              ? "border-teal/40 bg-teal-soft text-teal"
              : c === "unclear"
                ? "border-amber/40 bg-amber-soft text-amber"
                : "border-coral/40 bg-coral-soft text-coral";
          return (
            <button
              key={c}
              type="button"
              disabled={busy || isCurr}
              onClick={() => onClassify(c)}
              className={`rounded-full border px-2.5 py-0.5 text-[0.625rem] font-semibold uppercase tracking-wider transition-colors ${
                isCurr
                  ? activeCls
                  : "border-rule bg-surface text-ink-4 hover:border-rule-strong hover:text-ink-2"
              }`}
            >
              {c}
            </button>
          );
        })}
        <span className="mono ml-auto text-[0.625rem] text-ink-4">{r.category}</span>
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
