"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  FileDiff,
  HelpCircle,
  Mail,
  MessageSquareWarning,
  PlusCircle,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  XCircle,
} from "lucide-react";
import { api, ClientApiError, copyText, SCOPE_META } from "@/lib/client";
import {
  Badge,
  Button,
  DialogModal,
  EmptyState,
  InfoTooltip,
  Spinner,
  textareaClass,
  useToast,
} from "@/components/ui";
const DiffView = dynamic(
  () => import("@/components/ui/diff-view").then((m) => m.DiffView),
  { ssr: false },
);
const Markdown = dynamic(
  () => import("@/components/ui/markdown").then((m) => m.Markdown),
  { ssr: false },
);
import { useProject } from "@/lib/use-project";
import {
  buildBoundarySafeReply,
  summarizeScopeEstimates,
  type ReplyTone,
} from "@/lib/ai/scope-reply";
import type { ScopeItem, ScopeRequest } from "@/db/schema";

type GroupKey = keyof typeof SCOPE_META;
type DecisionFilter = "all" | "pending" | "accepted" | "rejected" | "clarify";

const ORDER: GroupKey[] = ["modified", "new", "unclear", "included"];

const SAMPLE =
  "Hi — quick follow up. Can we also add Apple Pay and a monthly subscription option, plus customer accounts with order history? And make the whole thing feel a bit more premium.";

const GROUP_STYLE: Record<
  GroupKey,
  { icon: typeof AlertTriangle; activeCls: string; badgeCls: string; desc: string }
> = {
  modified: {
    icon: FileDiff,
    activeCls: "border-amber bg-amber-soft/50 shadow-[var(--shadow-sm)]",
    badgeCls: "bg-amber-soft text-amber",
    desc: "Changes existing baseline",
  },
  new: {
    icon: PlusCircle,
    activeCls: "border-coral bg-coral-soft/50 shadow-[var(--shadow-sm)]",
    badgeCls: "bg-coral-soft text-coral",
    desc: "Net-new scope creep",
  },
  unclear: {
    icon: MessageSquareWarning,
    activeCls: "border-lavender bg-lavender-soft/50 shadow-[var(--shadow-sm)]",
    badgeCls: "bg-lavender-soft text-lavender",
    desc: "Too vague to estimate",
  },
  included: {
    icon: CheckCircle2,
    activeCls: "border-teal bg-teal-soft/50 shadow-[var(--shadow-sm)]",
    badgeCls: "bg-teal-soft text-teal",
    desc: "Already covered in baseline",
  },
};

export default function ScopeGuardPage() {
  const { id } = useParams<{ id: string }>();
  const { data, loading, error, reload } = useProject(id);
  const { node, ok, error: fail } = useToast();

  const [content, setContent] = useState("");
  const [busy, setBusy] = useState(false);
  const [blocked, setBlocked] = useState<string | null>(null);
  const [activeRequest, setActiveRequest] = useState<string | null>(null);
  const [provider, setProvider] = useState<string | null>(null);
  const [confirmDeleteRun, setConfirmDeleteRun] = useState(false);
  const [includedRounds, setIncludedRounds] = useState(2);
  const [groupFilter, setGroupFilter] = useState<GroupKey | "all">("all");
  const [stateFilter, setStateFilter] = useState<DecisionFilter>("all");
  const [query, setQuery] = useState("");
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyTone, setReplyTone] = useState<ReplyTone>("collaborative");
  const [estimateDrafts, setEstimateDrafts] = useState<
    Record<string, { hours: string; cost: string }>
  >({});

  const requests = useMemo(
    () => (data?.scopeRequests ?? []) as unknown as ScopeRequest[],
    [data?.scopeRequests],
  );
  const allItems = useMemo(
    () => (data?.scopeItems ?? []) as unknown as ScopeItem[],
    [data?.scopeItems],
  );

  const shownRequest = activeRequest
    ? requests.find((r) => r.id === activeRequest) ?? requests[0]
    : requests[0];

  const items = useMemo(
    () => (shownRequest ? allItems.filter((i) => i.requestId === shownRequest.id) : []),
    [allItems, shownRequest],
  );

  const decidedCount = useMemo(
    () => items.filter((i) => i.state !== "pending").length,
    [items],
  );

  const estimateSummary = useMemo(() => summarizeScopeEstimates(items), [items]);

  const clientReplyDraft = useMemo(() => {
    if (!items.length) return "";
    return buildBoundarySafeReply({
      projectName: data?.project.name ?? "the project",
      clientName: data?.project.client,
      baselineVersion: data?.baselines[0]?.version ?? 1,
      tone: replyTone,
      items,
    });
  }, [items, data, replyTone]);

  if (loading) {
    return (
      <div className="flex items-center gap-3 py-16 text-ink-3">
        <Spinner /> Loading ScopeGuard…
      </div>
    );
  }
  if (error || !data) {
    return <EmptyState title="Could not load ScopeGuard" body={error ?? ""} code="ERR" />;
  }

  const baseline = data.baselines[0];

  const run = async () => {
    setBusy(true);
    setBlocked(null);
    try {
      const res = await api<{
        needsBaseline?: boolean;
        message?: string;
        request?: { id: string };
        provider?: string;
        model?: string;
      }>(`/api/projects/${id}/scopeguard`, { json: { content } });
      setProvider(`${res.provider}/${res.model}`);
      setActiveRequest(res.request?.id ?? null);
      setContent("");
      await reload();
      ok("Comparison complete.");
    } catch (e) {
      if (e instanceof ClientApiError) {
        const detail = (e.detail as { message?: string } | undefined)?.message;
        if (e.status === 409) {
          setBlocked(e.message);
        } else {
          fail(detail ?? e.message);
        }
      } else {
        fail("Comparison failed.");
      }
    } finally {
      setBusy(false);
    }
  };

  const setState = async (itemId: string, state: string, msg: string) => {
    setBusy(true);
    try {
      await api(`/api/projects/${id}/scopeguard/${itemId}`, {
        method: "PATCH",
        json: { state },
      });
      await reload();
      ok(msg);
    } catch (e) {
      fail(e instanceof ClientApiError ? e.message : "Could not save that decision.");
    } finally {
      setBusy(false);
    }
  };

  const saveEstimate = async (itemId: string, hoursRaw: string, costRaw: string) => {
    const parsedH = hoursRaw.trim() === "" ? null : Math.max(0, Math.round(Number(hoursRaw)));
    const parsedC = costRaw.trim() === "" ? null : Math.max(0, Math.round(Number(costRaw)));
    if ((parsedH !== null && Number.isNaN(parsedH)) || (parsedC !== null && Number.isNaN(parsedC))) {
      fail("Enter valid whole numbers for hours and cost.");
      return;
    }
    setBusy(true);
    try {
      await api(`/api/projects/${id}/scopeguard/${itemId}`, {
        method: "PATCH",
        json: { estimatedHours: parsedH, estimatedCost: parsedC },
      });
      await reload();
      ok("Change-order estimate saved.");
    } catch (e) {
      fail(e instanceof ClientApiError ? e.message : "Could not save estimate.");
    } finally {
      setBusy(false);
    }
  };

  const promote = async (itemId: string) => {
    setBusy(true);
    try {
      await api(`/api/projects/${id}/scopeguard/${itemId}`, { method: "POST", json: {} });
      await reload();
      ok("Added to a new brief revision and synced to project workspace.");
    } catch (e) {
      fail(e instanceof ClientApiError ? e.message : "Could not promote that item.");
    } finally {
      setBusy(false);
    }
  };

  const deleteRun = async (requestId: string) => {
    setBusy(true);
    try {
      await api(`/api/projects/${id}/scopeguard?requestId=${encodeURIComponent(requestId)}`, {
        method: "DELETE",
      });
      setConfirmDeleteRun(false);
      setActiveRequest(null);
      await reload();
      ok("Comparison run deleted.");
    } catch (e) {
      fail(e instanceof ClientApiError ? e.message : "Could not delete run.");
    } finally {
      setBusy(false);
    }
  };

  const filteredItems = items.filter((it) => {
    if (groupFilter !== "all" && it.classification !== groupFilter) return false;
    if (stateFilter !== "all" && it.state !== stateFilter) return false;
    if (!query.trim()) return true;
    const s = query.toLowerCase();
    return (
      it.newText.toLowerCase().includes(s) ||
      (it.originalText ?? "").toLowerCase().includes(s) ||
      it.explanation.toLowerCase().includes(s)
    );
  });

  const grouped = ORDER.filter((k) => groupFilter === "all" || groupFilter === k)
    .map((k) => ({
      key: k,
      rows: filteredItems.filter((i) => i.classification === k),
    }))
    .filter((g) => g.rows.length);

  const counts = ORDER.reduce(
    (acc, k) => ({ ...acc, [k]: items.filter((i) => i.classification === k).length }),
    {} as Record<string, number>,
  );

  return (
    <div className="space-y-4">
      {node}

      {/* Compact Command Header */}
      <section className="no-print rounded-2xl border border-rule bg-surface px-4 py-4 shadow-[var(--shadow-sm)] sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-xl font-semibold tracking-tight text-ink sm:text-2xl">
                Scope Check
              </h1>
              {baseline ? (
                <Badge tone="teal">Baseline v{baseline.version}</Badge>
              ) : (
                <Badge tone="coral">No baseline</Badge>
              )}
              <InfoTooltip label="Compares new client messages strictly against your immutable baseline snapshot using word-level diffs so scope creep never slips in unnoticed.">
                <button
                  type="button"
                  aria-label="How Scope Check works"
                  className="inline-flex h-5 w-5 items-center justify-center rounded-full text-ink-4 hover:bg-surface-2 hover:text-ink"
                >
                  <HelpCircle className="h-3.5 w-3.5" />
                </button>
              </InfoTooltip>
            </div>
            <p className="mt-0.5 text-xs text-ink-3 sm:text-sm">
              Paste any follow-up email or Slack message to detect scope creep, estimate change orders, and draft a client reply.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {items.length > 0 && (
              <Button onClick={() => setReplyOpen(true)}>
                <Mail className="h-3.5 w-3.5" />
                <span>Draft client reply</span>
              </Button>
            )}
            <Link href={`/app/projects/${id}/baseline`}>
              <Button variant="outline">Baseline</Button>
            </Link>
          </div>
        </div>
      </section>

      {/* No baseline guard */}
      {!baseline ? (
        <div className="rounded-2xl border border-amber/40 bg-amber-soft/60 p-6 shadow-[var(--shadow-sm)]">
          <div className="flex items-center gap-2 text-amber">
            <ShieldCheck className="h-4 w-4" />
            <span className="label">ScopeGuard needs an approved baseline</span>
          </div>
          <h2 className="mt-3 font-display text-2xl font-semibold leading-snug text-ink">
            Approve a baseline before comparing new client requests.
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-2">
            ScopeGuard never guesses against a moving target. Once you lock Baseline v1,
            every follow-up message is compared strictly against that immutable snapshot.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link href={`/app/projects/${id}/baseline`}>
              <Button>Review &amp; approve baseline →</Button>
            </Link>
            <Link href={`/app/projects/${id}/evidence`}>
              <Button variant="outline">Open Requirements</Button>
            </Link>
          </div>
        </div>
      ) : (
        <>
          {/* Revision-Round Burn Meter & Change-Order Summary */}
          <section className="rounded-2xl border border-rule bg-surface px-4 py-3.5 shadow-[var(--shadow-sm)] sm:px-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-xs font-semibold uppercase tracking-wider text-ink-4">
                  Revision-Round Burn
                </span>
                <Badge
                  tone={
                    requests.length > includedRounds
                      ? "coral"
                      : requests.length === includedRounds
                        ? "amber"
                        : "teal"
                  }
                >
                  {requests.length} of {includedRounds} rounds used
                  {requests.length > includedRounds ? " · Over limit" : ""}
                </Badge>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs text-ink-3">
                <label className="flex items-center gap-1.5">
                  <span>Contract cap:</span>
                  <select
                    aria-label="Included revision rounds"
                    value={includedRounds}
                    onChange={(e) => setIncludedRounds(Number(e.target.value))}
                    className="rounded-lg border border-rule bg-bg px-2 py-0.5 text-xs font-medium text-ink focus:border-teal focus:outline-none"
                  >
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>
                        {n} {n === 1 ? "round" : "rounds"}
                      </option>
                    ))}
                  </select>
                </label>
                {items.length > 0 && (
                  <span className="mono text-ink-2">
                    +
                    {items.reduce((acc, it) => acc + (it.estimatedHours ?? 0), 0)}h · +$
                    {items
                      .reduce((acc, it) => acc + (it.estimatedCost ?? 0), 0)
                      .toLocaleString()}
                  </span>
                )}
              </div>
            </div>

            <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-surface-2">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  requests.length > includedRounds
                    ? "bg-coral"
                    : requests.length === includedRounds
                      ? "bg-amber"
                      : "bg-teal"
                }`}
                style={{
                  width: `${Math.min(100, Math.round((requests.length / includedRounds) * 100))}%`,
                }}
              />
            </div>
          </section>
          {/* New client message composer */}
          <div className="rounded-2xl border border-rule bg-surface p-5 shadow-[var(--shadow-sm)]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="label text-ink-4">New client message</div>
              <button
                type="button"
                onClick={() => setContent(SAMPLE)}
                className="inline-flex items-center gap-1 rounded-lg border border-rule bg-surface-2/60 px-2.5 py-1 text-[0.6875rem] font-semibold text-ink-3 transition-colors hover:border-teal hover:text-teal"
              >
                <Sparkles className="h-3 w-3" />
                Load sample follow-up
              </button>
            </div>
            <textarea
              rows={4}
              maxLength={40000}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Paste the latest email, Slack thread, or change request from the client…"
              className={`${textareaClass} mt-3 font-mono text-sm`}
            />
            {content.trim().length > 0 && content.trim().length < 20 && (
              <p className="mt-1.5 text-xs text-amber">
                Paste at least 20 characters to compare against the baseline.
              </p>
            )}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <span className="mono text-[0.6875rem] text-ink-4">
                comparing against Baseline v{baseline.version} ·{" "}
                {content.trim().split(/\s+/).filter(Boolean).length} words
              </span>
              <Button
                onClick={() => void run()}
                disabled={busy || content.trim().length < 20}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                {busy ? "Comparing…" : "Run comparison"}
              </Button>
            </div>
            {blocked && (
              <div className="mt-4 rounded-xl border border-amber/40 bg-amber-soft px-4 py-3 text-sm text-amber">
                {blocked}
              </div>
            )}
          </div>

          {/* Comparison run history pills */}
          {requests.length > 0 && (
            <div className="space-y-3 no-print">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-ink-4">History:</span>
                  {requests.map((r, i) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => {
                        setActiveRequest(r.id);
                        setConfirmDeleteRun(false);
                      }}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                        shownRequest?.id === r.id
                          ? "border-ink bg-ink text-bg"
                          : "border-rule bg-surface text-ink-3 hover:border-ink-4 hover:text-ink"
                      }`}
                    >
                      Run {requests.length - i} ·{" "}
                      {new Date(r.createdAt).toISOString().slice(0, 10)}
                    </button>
                  ))}
                </div>

                {shownRequest && (
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="mono text-[0.6875rem] text-ink-4">
                      {decidedCount}/{items.length} decided · engine:{" "}
                      {provider ?? shownRequest.provider}
                    </span>
                    {confirmDeleteRun ? (
                      <div className="inline-flex items-center gap-1.5 rounded-lg border border-coral/40 bg-coral-soft/60 px-2.5 py-1 text-xs">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void deleteRun(shownRequest.id)}
                          className="font-semibold text-coral hover:underline"
                        >
                          Confirm delete
                        </button>
                        <span className="text-ink-4">/</span>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteRun(false)}
                          className="text-ink-3 hover:text-ink"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setConfirmDeleteRun(true)}
                        className="inline-flex items-center gap-1 rounded-lg border border-rule bg-surface px-2.5 py-1 text-xs font-medium text-ink-3 transition-colors hover:border-coral/50 hover:text-coral"
                      >
                        <Trash2 className="h-3 w-3" />
                        Delete run
                      </button>
                    )}
                  </div>
                )}
              </div>

              {shownRequest && (
                <details className="rounded-2xl border border-rule bg-surface shadow-[var(--shadow-sm)]">
                  <summary className="flex cursor-pointer items-center justify-between px-4 py-3 text-xs font-semibold text-ink-2 hover:text-ink">
                    <span>Submitted client message (Run source)</span>
                    <span className="mono text-[0.6875rem] text-ink-4">
                      {shownRequest.content.length} chars · click to expand
                    </span>
                  </summary>
                  <div className="border-t border-rule px-4 py-3">
                    <div className="mb-2 flex justify-end">
                      <button
                        type="button"
                        onClick={async () => {
                          const done = await copyText(shownRequest.content);
                          if (done) ok("Submitted message copied.");
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-rule bg-surface-2 px-2.5 py-1 text-[0.6875rem] font-medium text-ink-2 hover:text-ink"
                      >
                        <Copy className="h-3 w-3" />
                        Copy
                      </button>
                    </div>
                    <p className="whitespace-pre-wrap font-mono text-xs leading-relaxed text-ink-2">
                      {shownRequest.content}
                    </p>
                  </div>
                </details>
              )}
            </div>
          )}

          {/* Results */}
          {!shownRequest ? (
            <EmptyState
              title="No comparisons run yet"
              body="Paste a client follow-up message above (or click Load sample follow-up). Scope Check will classify every statement against your locked baseline."
              code="SG"
            />
          ) : (
            <>
              {/* Unified Classification Tabs + Triage Filter + Search */}
              <section className="no-print rounded-2xl border border-rule bg-surface p-3 shadow-[var(--shadow-sm)]">
                <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setGroupFilter("all")}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                        groupFilter === "all"
                          ? "border-ink bg-ink text-bg"
                          : "border-rule bg-bg text-ink-3 hover:border-ink-4 hover:text-ink"
                      }`}
                    >
                      <span>All</span>
                      <span
                        className={`mono text-[0.6875rem] ${
                          groupFilter === "all" ? "text-bg/80" : "text-ink-4"
                        }`}
                      >
                        {items.length}
                      </span>
                    </button>
                    {ORDER.map((k) => {
                      const active = groupFilter === k;
                      const dot =
                        k === "new"
                          ? "bg-coral"
                          : k === "modified"
                            ? "bg-amber"
                            : k === "unclear"
                              ? "bg-lavender"
                              : "bg-teal";
                      return (
                        <button
                          key={k}
                          type="button"
                          onClick={() => setGroupFilter(active ? "all" : k)}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                            active
                              ? "border-ink bg-ink text-bg"
                              : "border-rule bg-bg text-ink-3 hover:border-ink-4 hover:text-ink"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${active ? "bg-bg" : dot}`}
                          />
                          <span>{SCOPE_META[k].label}</span>
                          <span
                            className={`mono text-[0.6875rem] ${
                              active ? "text-bg/80" : "text-ink-4"
                            }`}
                          >
                            {counts[k] ?? 0}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Filter by triage decision"
                      value={stateFilter}
                      onChange={(e) => setStateFilter(e.target.value as DecisionFilter)}
                      className="rounded-lg border border-rule bg-bg px-2.5 py-1.5 text-xs font-medium text-ink focus:border-teal focus:outline-none"
                    >
                      <option value="all">All decisions</option>
                      <option value="pending">Pending</option>
                      <option value="accepted">Accepted</option>
                      <option value="rejected">Rejected</option>
                      <option value="clarify">Clarify</option>
                    </select>
                    <div className="relative min-w-0 flex-1 sm:w-56 sm:flex-initial">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-4" />
                      <input
                        type="search"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        aria-label="Search scope items"
                        className="w-full rounded-lg border border-rule bg-bg py-1.5 pl-8 pr-3 text-xs text-ink placeholder:text-ink-4 focus:border-teal focus:outline-none"
                        placeholder="Filter statements…"
                      />
                    </div>
                  </div>
                </div>
              </section>

              {grouped.length === 0 ? (
                <EmptyState
                  title="Nothing matches this filter"
                  body="Reset the classification or decision state filters to view all compared items."
                  code="00"
                  action={
                    <Button
                      variant="outline"
                      onClick={() => {
                        setGroupFilter("all");
                        setStateFilter("all");
                        setQuery("");
                      }}
                    >
                      Reset filters
                    </Button>
                  }
                />
              ) : (
                <div className="space-y-8">
                  {grouped.map((g) => {
                    const meta = SCOPE_META[g.key];
                    return (
                      <section key={g.key}>
                        <div className="flex items-center gap-3 border-b border-rule pb-2">
                          <span
                            className={`mono flex h-7 w-7 items-center justify-center rounded-xl border text-sm font-bold ${meta.className}`}
                            aria-hidden
                          >
                            {meta.mark}
                          </span>
                          <h2 className="font-display text-xl font-semibold text-ink">
                            {meta.label}
                          </h2>
                          <span className="mono ml-auto text-xs text-ink-4">
                            {g.rows.length} item{g.rows.length === 1 ? "" : "s"}
                          </span>
                        </div>

                        <ul className="mt-3 space-y-3">
                          {g.rows.map((it) => {
                            const isPromoted = Boolean(
                              it.promotedAt || it.promotedBriefVersion != null,
                            );
                            return (
                              <li
                                key={it.id}
                                className="rounded-2xl border border-rule bg-surface p-5 shadow-[var(--shadow-sm)]"
                              >
                                <div className="grid gap-5 lg:grid-cols-2">
                                  <div>
                                    <div className="label text-ink-4">
                                      Approved baseline
                                    </div>
                                    <p className="mt-2 text-sm leading-relaxed text-ink-2">
                                      {it.originalText || (
                                        <span className="italic text-ink-4">
                                          No comparable approved requirement in baseline.
                                        </span>
                                      )}
                                    </p>
                                  </div>
                                  <div className="border-l-2 border-coral/50 pl-4">
                                    <div className="label text-coral">
                                      New client statement
                                    </div>
                                    <p className="mt-2 font-mono text-sm leading-relaxed text-ink">
                                      “{it.newText}”
                                    </p>
                                  </div>
                                </div>

                                <div className="mt-4 grid gap-4 border-t border-rule pt-4 md:grid-cols-3">
                                  <div>
                                    <div className="label text-ink-4">Explanation</div>
                                    <Markdown content={it.explanation} className="mt-1.5" />
                                  </div>
                                  <div>
                                    <div className="label text-ink-4">
                                      Potential impact
                                    </div>
                                    <p className="mt-1.5 text-sm leading-relaxed text-ink-3">
                                      {it.impact || "No downstream impact established."}
                                    </p>
                                  </div>
                                  <div>
                                    <div className="label text-ink-4">
                                      Supporting evidence
                                    </div>
                                    <p className="mt-1.5 font-mono text-xs leading-relaxed text-ink-3">
                                      {it.evidence}
                                    </p>
                                    <div className="mt-2.5 flex flex-wrap gap-2">
                                      <Badge
                                        tone={
                                          it.confidence === "high"
                                            ? "teal"
                                            : it.confidence === "medium"
                                              ? "amber"
                                              : "neutral"
                                        }
                                      >
                                        {it.confidence} signal
                                      </Badge>
                                        <Badge
                                          tone={
                                            it.state === "accepted"
                                              ? "teal"
                                              : it.state === "rejected"
                                                ? "coral"
                                                : it.state === "clarify"
                                                  ? "amber"
                                                  : "neutral"
                                          }
                                        >
                                          {it.state}
                                        </Badge>
                                        {((it.estimatedHours ?? 0) > 0 ||
                                          (it.estimatedCost ?? 0) > 0) && (
                                          <Badge tone="lavender">
                                            {[
                                              it.estimatedHours ? `+${it.estimatedHours}h` : null,
                                              it.estimatedCost
                                                ? `+$${it.estimatedCost.toLocaleString()}`
                                                : null,
                                            ]
                                              .filter(Boolean)
                                              .join(" · ")}
                                          </Badge>
                                        )}
                                      </div>
                                    </div>
                                  </div>

                                  {it.classification !== "included" && (
                                    <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-rule bg-surface-2/60 px-3 py-2 no-print">
                                      <span className="text-[0.6875rem] font-semibold uppercase tracking-wider text-ink-3">
                                        Change-order estimate
                                      </span>
                                      <label className="flex items-center gap-1 text-xs text-ink-3">
                                        <span>+Hours</span>
                                        <input
                                          type="number"
                                          min={0}
                                          max={2000}
                                          placeholder="0"
                                          value={
                                            estimateDrafts[it.id]?.hours ??
                                            (it.estimatedHours != null ? String(it.estimatedHours) : "")
                                          }
                                          onChange={(e) =>
                                            setEstimateDrafts((prev) => ({
                                              ...prev,
                                              [it.id]: {
                                                hours: e.target.value,
                                                cost:
                                                  prev[it.id]?.cost ??
                                                  (it.estimatedCost != null
                                                    ? String(it.estimatedCost)
                                                    : ""),
                                              },
                                            }))
                                          }
                                          className="w-16 rounded-lg border border-rule bg-surface px-2 py-1 text-xs text-ink focus:border-teal focus:outline-none"
                                        />
                                      </label>
                                      <label className="flex items-center gap-1 text-xs text-ink-3">
                                        <span>+$</span>
                                        <input
                                          type="number"
                                          min={0}
                                          max={1000000}
                                          placeholder="0"
                                          value={
                                            estimateDrafts[it.id]?.cost ??
                                            (it.estimatedCost != null ? String(it.estimatedCost) : "")
                                          }
                                          onChange={(e) =>
                                            setEstimateDrafts((prev) => ({
                                              ...prev,
                                              [it.id]: {
                                                hours:
                                                  prev[it.id]?.hours ??
                                                  (it.estimatedHours != null
                                                    ? String(it.estimatedHours)
                                                    : ""),
                                                cost: e.target.value,
                                              },
                                            }))
                                          }
                                          className="w-24 rounded-lg border border-rule bg-surface px-2 py-1 text-xs text-ink focus:border-teal focus:outline-none"
                                        />
                                      </label>
                                      <Button
                                        variant="outline"
                                        disabled={busy}
                                        onClick={() =>
                                          void saveEstimate(
                                            it.id,
                                            estimateDrafts[it.id]?.hours ??
                                              (it.estimatedHours != null
                                                ? String(it.estimatedHours)
                                                : ""),
                                            estimateDrafts[it.id]?.cost ??
                                              (it.estimatedCost != null
                                                ? String(it.estimatedCost)
                                                : ""),
                                          )
                                        }
                                      >
                                        Save estimate
                                      </Button>
                                    </div>
                                  )}

                                {/* Quick Decision Footer ("Board meeting" 2-action + clarify pattern) */}
                                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-rule pt-3.5 no-print">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <Button
                                      variant={it.state === "clarify" ? "solid" : "ghost"}
                                      disabled={busy}
                                      onClick={() =>
                                        void setState(
                                          it.id,
                                          "clarify",
                                          "Flagged for clarification.",
                                        )
                                      }
                                    >
                                      <MessageSquareWarning className="h-3.5 w-3.5" />
                                      Clarify
                                    </Button>
                                  </div>

                                  <div className="flex flex-wrap items-center gap-2">
                                    <Button
                                      variant={it.state === "rejected" ? "danger" : "outline"}
                                      disabled={busy}
                                      onClick={() =>
                                        void setState(
                                          it.id,
                                          "rejected",
                                          "Rejected — outside baseline.",
                                        )
                                      }
                                    >
                                      <XCircle className="h-3.5 w-3.5" />
                                      Out of scope
                                    </Button>
                                    <Button
                                      variant={it.state === "accepted" ? "solid" : "outline"}
                                      disabled={busy}
                                      onClick={() =>
                                        void setState(
                                          it.id,
                                          "accepted",
                                          "Accepted into scope.",
                                        )
                                      }
                                    >
                                      <Check className="h-3.5 w-3.5" />
                                      {it.classification === "included" ? "Confirm" : "Accept + Quote"}
                                    </Button>
                                    {it.state === "accepted" && (
                                      <Button
                                        disabled={busy || isPromoted}
                                        onClick={() => void promote(it.id)}
                                      >
                                        {isPromoted
                                          ? it.promotedBriefVersion != null
                                            ? `Promoted (Brief v${it.promotedBriefVersion})`
                                            : "Promoted to brief"
                                          : "Promote to brief"}
                                      </Button>
                                    )}
                                    {it.state === "accepted" && isPromoted && (
                                      <Link href={`/app/projects/${id}/baseline`}>
                                        <Button variant="outline">
                                          Approve baseline <ArrowRight className="h-3.5 w-3.5" />
                                        </Button>
                                      </Link>
                                    )}
                                  </div>
                                </div>

                                {it.originalText && it.newText && (
                                  <div className="mt-4">
                                    <DiffView
                                      beforeLabel="Approved baseline"
                                      afterLabel="New client statement"
                                      before={it.originalText}
                                      after={it.newText}
                                    />
                                  </div>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      </section>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </>
      )}

      {/* Client Change-Order Reply Modal */}
      <DialogModal
        open={replyOpen}
        onOpenChange={setReplyOpen}
        size="lg"
        title="Boundary-safe client reply"
        description="Compiled from your baseline, ScopeGuard decisions, and change-order estimates."
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-xl border border-rule bg-surface-2 p-0.5">
              {(
                [
                  ["collaborative", "Collaborative"],
                  ["firm", "Firm & Clear"],
                  ["executive", "Executive"],
                ] as const
              ).map(([tone, label]) => (
                <button
                  key={tone}
                  type="button"
                  onClick={() => setReplyTone(tone)}
                  className={`rounded-lg px-3 py-1 text-xs font-medium transition ${
                    replyTone === tone
                      ? "bg-surface text-ink shadow-[var(--shadow-sm)]"
                      : "text-ink-3 hover:text-ink"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {(estimateSummary.totalHours > 0 || estimateSummary.totalCost > 0) && (
              <Badge tone="lavender">
                Delta:{" "}
                {[
                  estimateSummary.totalHours > 0 ? `+${estimateSummary.totalHours}h` : null,
                  estimateSummary.totalCost > 0
                    ? `+$${estimateSummary.totalCost.toLocaleString()}`
                    : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </Badge>
            )}
          </div>
          <textarea
            readOnly
            rows={10}
            value={clientReplyDraft}
            className={`${textareaClass} max-h-[42dvh] font-mono text-xs leading-relaxed`}
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setReplyOpen(false)}>
              Close
            </Button>
            <Button
              onClick={async () => {
                const done = await copyText(clientReplyDraft);
                if (done) {
                  ok("Client reply copied to clipboard.");
                  setReplyOpen(false);
                } else {
                  fail("Clipboard unavailable in this browser.");
                }
              }}
            >
              <Copy className="h-3.5 w-3.5" />
              Copy reply
            </Button>
          </div>
        </div>
      </DialogModal>
    </div>
  );
}
