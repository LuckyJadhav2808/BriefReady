"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  GitFork,
  HelpCircle,
  LayoutGrid,
  List,
  MessageSquarePlus,
  Plus,
  RefreshCw,
  Search,
  Send,
  Trash2,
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
import { DependencyBoard } from "@/components/app/dependency-board";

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

  const inspectorRef = useRef<HTMLElement>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [originFilter, setOriginFilter] = useState<OriginFilter>("all");
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>("all");
  const [query, setQuery] = useState("");
  const [viewMode, setViewMode] = useState<ViewMode>("canvas");
  const [busy, setBusy] = useState(false);
  const [answerDraft, setAnswerDraft] = useState("");
  const [questionDraft, setQuestionDraft] = useState("");
  const [linkTargetId, setLinkTargetId] = useState("");
  const [linkDirection, setLinkDirection] = useState<"blocks" | "blocked_by">("blocks");
  const [linkRationale, setLinkRationale] = useState("");

  const focusNode = (nodeId: string) => {
    setSelected(nodeId);
    requestAnimationFrame(() => {
      inspectorRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
  };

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

  const nodeMap = new Map(data.nodes.map((n) => [n.id, n]));

  return (
    <div className="space-y-4">
      {toastNode}

      {/* Unified Compact Header + Filter/Search Bar */}
      <section className="no-print rounded-2xl border border-rule bg-surface px-4 py-4 shadow-[var(--shadow-sm)] sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-xl font-semibold tracking-tight text-ink sm:text-2xl">
                Dependencies
              </h1>
              <Badge tone={data.totalUnresolved > 0 ? "amber" : "teal"}>
                {data.totalUnresolved} unresolved
              </Badge>
              <InfoTooltip label="Left-to-right directed graph showing which unresolved client decisions block downstream work. Click any node to inspect or resolve it.">
                <button
                  type="button"
                  aria-label="How the dependency map works"
                  className="inline-flex h-5 w-5 items-center justify-center rounded-full text-ink-4 hover:bg-surface-2 hover:text-ink"
                >
                  <HelpCircle className="h-3.5 w-3.5" />
                </button>
              </InfoTooltip>
            </div>
            <p className="mt-0.5 text-xs text-ink-3 sm:text-sm">
              Trace what blocks what — click any node to confirm it, link dependencies, or ask the client.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-rule bg-bg p-0.5">
              <button
                type="button"
                onClick={() => setViewMode("canvas")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                  viewMode === "canvas"
                    ? "bg-surface text-ink shadow-[var(--shadow-sm)]"
                    : "text-ink-3 hover:text-ink"
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Board
              </button>
              <button
                type="button"
                onClick={() => setViewMode("list")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                  viewMode === "list"
                    ? "bg-surface text-ink shadow-[var(--shadow-sm)]"
                    : "text-ink-3 hover:text-ink"
                }`}
              >
                <List className="h-3.5 w-3.5" />
                List
              </button>
            </div>
            <Button variant="outline" onClick={() => void reanalyze()} disabled={busy}>
              <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </Button>
            <Link href={`/app/projects/${id}/questions`}>
              <Button>
                <span>Open Questions</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>
        </div>

        {data.nodes.length > 0 && (
          <div className="mt-3.5 flex flex-col gap-2.5 border-t border-rule pt-3 lg:flex-row lg:items-center lg:justify-between">
            {/* Origin Filter Tabs */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { key: "all", label: "All", count: data.nodes.length, dot: "" },
                  { key: "verified", label: "In source", count: verifiedCount, dot: "bg-amber" },
                  { key: "inferred", label: "Inferred gaps", count: inferredCount, dot: "bg-coral" },
                ] as const
              ).map((tab) => {
                const active = originFilter === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() =>
                      setOriginFilter(active && tab.key !== "all" ? "all" : tab.key)
                    }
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
                    <span className={`mono text-[0.6875rem] ${active ? "text-bg/80" : "text-ink-4"}`}>
                      {tab.count}
                    </span>
                  </button>
                );
              })}
              <span className="ml-1 hidden text-[0.6875rem] text-ink-4 sm:inline">
                · {data.edges.length} links
              </span>
            </div>

            {/* Priority Select + Search */}
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter by priority"
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value as PriorityFilter)}
                className="rounded-lg border border-rule bg-bg px-2.5 py-1.5 text-xs font-medium text-ink focus:border-teal focus:outline-none"
              >
                <option value="all">All priorities</option>
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
              <div className="relative min-w-0 flex-1 sm:w-56 sm:flex-initial">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-4" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  aria-label="Search dependency nodes"
                  className="w-full rounded-lg border border-rule bg-bg py-1.5 pl-8 pr-3 text-xs text-ink placeholder:text-ink-4 focus:border-teal focus:outline-none"
                  placeholder="Search decisions…"
                />
              </div>
            </div>
          </div>
        )}
      </section>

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

          {viewMode === "canvas" ? (
            <DependencyBoard
              nodes={data.nodes}
              edges={data.edges}
              selectedId={selected}
              filteredIds={filteredIds}
              onSelect={focusNode}
            />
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
          <section
            ref={inspectorRef}
            className="rounded-2xl border border-rule bg-surface p-6 shadow-[var(--shadow-sm)]"
          >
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
