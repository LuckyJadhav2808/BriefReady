"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { parseAsString, parseAsStringLiteral, useQueryState } from "nuqs";
import { useDebounce } from "use-debounce";
import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  HelpCircle,
  Link2,
  Mail,
  MessageSquarePlus,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Share2,
  Sparkles,
  Trash2,
  XCircle,
} from "lucide-react";
import { api, ClientApiError, copyText } from "@/lib/client";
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
import { useProject } from "@/lib/use-project";
import type { ClarificationQuestion, Requirement } from "@/db/schema";

type StatusFilter = "all" | "open" | "answered" | "dismissed";
type PriorityFilter = "all" | "critical" | "high" | "medium" | "low";
type AnswerOrigin = "client" | "user";

type Row = ClarificationQuestion & { requirement: Requirement | null };

const PRIORITY_ORDER = { critical: 0, high: 1, medium: 2, low: 3 } as const;

const PRIORITY_TONE = {
  critical: "coral",
  high: "amber",
  medium: "lavender",
  low: "neutral",
} as const;

export default function QuestionsPage() {
  const { id } = useParams<{ id: string }>();
  const { data, loading, error, reload } = useProject(id);
  const { node, ok, error: fail } = useToast();

  const [status, setStatus] = useQueryState(
    "status",
    parseAsStringLiteral(["all", "open", "answered", "dismissed"]).withDefault("all"),
  );
  const [priorityFilter, setPriorityFilter] = useQueryState(
    "priority",
    parseAsStringLiteral(["all", "critical", "high", "medium", "low"]).withDefault("all"),
  );
  const [query, setQuery] = useQueryState("q", parseAsString.withDefault(""));
  const [debouncedQuery] = useDebounce(query, 200);

  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [outreachOpen, setOutreachOpen] = useState(false);
  const [includeRationale, setIncludeRationale] = useState(true);
  const [outreachFormat, setOutreachFormat] = useState<"email" | "slack">("email");
  const [shareOpen, setShareOpen] = useState(false);
  const [shareToken, setShareToken] = useState<string | null>(null);
  const [shareEnabled, setShareEnabled] = useState(false);
  const [shareBusy, setShareBusy] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const openShareModal = async () => {
    setShareOpen(true);
    setShareBusy(true);
    try {
      const res = await api<{ shareToken: string | null; shareEnabled: boolean }>(
        `/api/projects/${id}/share`,
      );
      setShareToken(res.shareToken);
      setShareEnabled(res.shareEnabled);
    } catch (e) {
      fail(e instanceof ClientApiError ? e.message : "Could not load share link.");
    } finally {
      setShareBusy(false);
    }
  };

  const enableShare = async (rotate = false) => {
    setShareBusy(true);
    try {
      const res = await api<{ shareToken: string; shareEnabled: boolean }>(
        `/api/projects/${id}/share`,
        { method: "POST", json: { rotate } },
      );
      setShareToken(res.shareToken);
      setShareEnabled(res.shareEnabled);
      const url = `${window.location.origin}/share/${res.shareToken}`;
      const copied = await copyText(url);
      ok(
        rotate
          ? "New client link generated and copied."
          : copied
            ? "Client link enabled and copied to clipboard."
            : "Client link enabled.",
      );
    } catch (e) {
      fail(e instanceof ClientApiError ? e.message : "Could not enable share link.");
    } finally {
      setShareBusy(false);
    }
  };

  const disableShare = async () => {
    setShareBusy(true);
    try {
      await api(`/api/projects/${id}/share`, { method: "DELETE" });
      setShareEnabled(false);
      ok("Client share link disabled.");
    } catch (e) {
      fail(e instanceof ClientApiError ? e.message : "Could not disable share link.");
    } finally {
      setShareBusy(false);
    }
  };

  const syncAnswersToBrief = async () => {
    setSyncing(true);
    try {
      const res = await api<{ syncedRequirements: number; syncedBriefEntries: number }>(
        `/api/projects/${id}/questions/sync`,
        { method: "POST", json: {} },
      );
      await reload();
      if (res.syncedRequirements === 0 && res.syncedBriefEntries === 0) {
        ok("All answered questions are already synced to Brief & Requirements.");
      } else {
        ok(
          `Synced ${res.syncedRequirements} requirement${res.syncedRequirements === 1 ? "" : "s"} and ${res.syncedBriefEntries} brief entr${res.syncedBriefEntries === 1 ? "y" : "ies"}.`,
        );
      }
    } catch (e) {
      fail(e instanceof ClientApiError ? e.message : "Could not sync answers.");
    } finally {
      setSyncing(false);
    }
  };

  const rows = useMemo(
    () => (data?.questions ?? []) as unknown as Row[],
    [data],
  );

  const counts = useMemo(() => {
    const open = rows.filter((r) => r.status === "open").length;
    const answered = rows.filter((r) => r.status === "answered").length;
    const dismissed = rows.filter((r) => r.status === "dismissed").length;
    const total = rows.length;
    const resolvedPct = total > 0 ? Math.round(((answered + dismissed) / total) * 100) : 0;
    return { total, open, answered, dismissed, resolvedPct };
  }, [rows]);

  const visible = useMemo(() => {
    const list = rows.filter((q) => {
      if (status !== "all" && q.status !== status) return false;
      if (priorityFilter !== "all" && q.priority !== priorityFilter) return false;
      if (!debouncedQuery.trim()) return true;
      const s = debouncedQuery.toLowerCase();
      return (
        q.question.toLowerCase().includes(s) ||
        q.explanation.toLowerCase().includes(s) ||
        (q.context ?? "").toLowerCase().includes(s) ||
        (q.answer ?? "").toLowerCase().includes(s) ||
        (q.requirement?.title ?? "").toLowerCase().includes(s)
      );
    });
    return [...list].sort((a, b) => {
      // Open questions surface first when viewing "all", then sorted by priority & position
      if (status === "all" && a.status !== b.status) {
        const order = { open: 0, answered: 1, dismissed: 2 } as const;
        const sd =
          order[a.status as keyof typeof order] - order[b.status as keyof typeof order];
        if (sd !== 0) return sd;
      }
      const d =
        PRIORITY_ORDER[a.priority as keyof typeof PRIORITY_ORDER] -
        PRIORITY_ORDER[b.priority as keyof typeof PRIORITY_ORDER];
      if (d !== 0) return d;
      return a.position - b.position;
    });
  }, [rows, status, priorityFilter, debouncedQuery]);

  const patch = async (qid: string, body: Record<string, unknown>, msg: string) => {
    setBusy(true);
    try {
      await api(`/api/projects/${id}/questions/${qid}`, { method: "PATCH", json: body });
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

  const remove = async (qid: string) => {
    setBusy(true);
    try {
      await api(`/api/projects/${id}/questions/${qid}`, { method: "DELETE" });
      await reload();
      ok("Question deleted.");
    } catch (e) {
      fail(e instanceof ClientApiError ? e.message : "Could not delete.");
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
      await reload();
      ok("Linked requirement marked as confirmed.");
    } catch (e) {
      fail(
        e instanceof ClientApiError
          ? e.message
          : "Could not confirm linked requirement.",
      );
    } finally {
      setBusy(false);
    }
  };

  const moveQuestion = async (q: Row, neighbor: Row, dir: "up" | "down") => {
    setBusy(true);
    try {
      const samePos = q.position === neighbor.position;
      const nextPosQ = samePos
        ? dir === "up"
          ? Math.max(0, q.position)
          : q.position + 1
        : neighbor.position;
      const nextPosNeighbor = samePos
        ? dir === "up"
          ? q.position + 1
          : Math.max(0, q.position)
        : q.position;

      await Promise.all([
        api(`/api/projects/${id}/questions/${q.id}`, {
          method: "PATCH",
          json: { position: nextPosQ },
        }),
        api(`/api/projects/${id}/questions/${neighbor.id}`, {
          method: "PATCH",
          json: { position: nextPosNeighbor },
        }),
      ]);
      await reload();
      ok("Question order updated.");
    } catch (e) {
      fail(e instanceof ClientApiError ? e.message : "Could not reorder.");
    } finally {
      setBusy(false);
    }
  };

  const copyOne = async (q: Row) => {
    const text = [
      q.question,
      q.explanation ? `Why we're asking: ${q.explanation}` : "",
      q.context ? `Context: ${q.context}` : "",
    ]
      .filter(Boolean)
      .join("\n");
    const done = await copyText(text);
    setCopiedId(q.id);
    setTimeout(() => setCopiedId((prev) => (prev === q.id ? null : prev)), 1800);
    if (done) ok("Question copied.");
    else fail("Clipboard unavailable in this browser.");
  };

  const copyAllOpen = async () => {
    const open = visible.filter((q) => q.status === "open");
    if (!open.length) {
      fail("There are no open questions in this view.");
      return;
    }
    const text = open
      .map(
        (q, i) =>
          `${i + 1}. [${q.priority.toUpperCase()}] ${q.question}${
            q.explanation ? `\n   → ${q.explanation}` : ""
          }`,
      )
      .join("\n\n");
    const done = await copyText(text);
    if (done) ok(`${open.length} open question${open.length === 1 ? "" : "s"} copied.`);
    else fail("Clipboard unavailable in this browser.");
  };

  const openQuestionsForOutreach = useMemo(() => {
    const inView = visible.filter((q) => q.status === "open");
    return inView.length ? inView : rows.filter((q) => q.status === "open");
  }, [visible, rows]);

  const outreachDraft = useMemo(() => {
    const list = openQuestionsForOutreach;
    if (!list.length) return "All clarification questions are currently resolved!";
    const clientName = data?.project.client ? ` ${data.project.client}` : "";
    if (outreachFormat === "slack") {
      return [
        `Hey${clientName} — before we lock in the build for *${data?.project.name ?? "this project"}*, could you confirm ${list.length === 1 ? "this quick detail" : `these ${list.length} details`}?`,
        "",
        ...list.map((q, i) =>
          includeRationale && q.explanation
            ? `*${i + 1}. ${q.question}*\n> _${q.explanation}_`
            : `*${i + 1}. ${q.question}*`,
        ),
        "",
        "Feel free to reply inline — anything unsure we can align on quickly!",
      ].join("\n");
    }
    return [
      `Hi${clientName},`,
      "",
      `Before we finalize the scope for ${data?.project.name ?? "the project"}, I'd like to confirm a few details so we're working from the same understanding:`,
      "",
      ...list.map((q, i) =>
        includeRationale && q.explanation
          ? `${i + 1}. ${q.question}\n   Why this matters: ${q.explanation}`
          : `${i + 1}. ${q.question}`,
      ),
      "",
      "Anything you're unsure about, just let me know — I'd rather align now than assume.",
      "",
      "Thanks,",
    ].join("\n");
  }, [openQuestionsForOutreach, data, includeRationale, outreachFormat]);

  if (loading) {
    return (
      <div className="flex items-center gap-3 py-16 text-ink-3">
        <Spinner /> Loading questions…
      </div>
    );
  }
  if (error || !data) {
    return <EmptyState title="Could not load questions" body={error ?? ""} code="ERR" />;
  }

  return (
    <div className="space-y-6">
      {node}

      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-rule pb-5">
        <div>
          <div className="flex items-center gap-2">
            <span className="label text-ink-4">Clarification queue</span>
            <InfoTooltip label="Questions are ranked by impact so answering the top items unlocks the most downstream deliverables and removes scope risk.">
              <button
                type="button"
                aria-label="How questions are prioritized"
                className="inline-flex h-5 w-5 items-center justify-center rounded-full text-ink-4 hover:bg-surface-2 hover:text-ink"
              >
                <HelpCircle className="h-3.5 w-3.5" />
              </button>
            </InfoTooltip>
          </div>
          <h1 className="mt-2 font-display text-[clamp(1.75rem,3.4vw,2.5rem)] font-semibold leading-[1.05] tracking-[-0.02em]">
            {counts.open} open question{counts.open === 1 ? "" : "s"}
          </h1>
          <p className="mt-2 max-w-xl text-sm text-ink-3">
            Send unresolved questions to your client, record their replies inline, and
            turn ambiguity into confirmed scope.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <Button variant="outline" onClick={() => void openShareModal()}>
            <Share2 className="h-3.5 w-3.5" />
            Share client link
          </Button>
          <Button
            variant="outline"
            disabled={syncing || counts.answered === 0}
            onClick={() => void syncAnswersToBrief()}
            title="Confirm linked requirements and append answered questions to Project Brief"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {syncing ? "Syncing…" : "Sync answers → Brief"}
          </Button>
          <Button variant="outline" onClick={copyAllOpen}>
            <Copy className="h-3.5 w-3.5" />
            Copy open
          </Button>
          <Button
            variant="outline"
            onClick={() => setOutreachOpen(true)}
            disabled={counts.open === 0}
          >
            <Mail className="h-3.5 w-3.5" />
            Client message
          </Button>
          <Button onClick={() => setCreating((v) => !v)}>
            <Plus className="h-3.5 w-3.5" />
            {creating ? "Cancel" : "Add question"}
          </Button>
        </div>
      </div>

      {/* 4-card interactive KPI filter strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 no-print">
        {(
          [
            {
              key: "all" as const,
              label: "All Questions",
              count: counts.total,
              sub: `${counts.resolvedPct}% resolved`,
              icon: HelpCircle,
              activeCls: "border-ink bg-surface shadow-[var(--shadow-sm)]",
              badgeCls: "bg-surface-2 text-ink",
            },
            {
              key: "open" as const,
              label: "Open",
              count: counts.open,
              sub: "Awaiting decision",
              icon: MessageSquarePlus,
              activeCls: "border-amber bg-amber-soft/50 shadow-[var(--shadow-sm)]",
              badgeCls: "bg-amber-soft text-amber",
            },
            {
              key: "answered" as const,
              label: "Answered",
              count: counts.answered,
              sub: "Decision on file",
              icon: CheckCircle2,
              activeCls: "border-teal bg-teal-soft/50 shadow-[var(--shadow-sm)]",
              badgeCls: "bg-teal-soft text-teal",
            },
            {
              key: "dismissed" as const,
              label: "Dismissed",
              count: counts.dismissed,
              sub: "Not applicable",
              icon: XCircle,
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
              onClick={() => setStatus(card.key)}
              className={`group flex flex-col justify-between rounded-2xl border p-4 text-left transition-all ${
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

      {/* Unified Search + Priority Filter Bar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rule bg-surface p-2.5">
        <div className="relative flex min-w-[220px] flex-1 items-center">
          <Search className="pointer-events-none absolute left-3 h-4 w-4 text-ink-4" />
          <input
            id="q-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search questions"
            className="w-full rounded-xl bg-transparent py-2 pl-9 pr-3 text-sm text-ink placeholder:text-ink-4 focus:outline-none"
            placeholder="Search question, rationale, answer, or linked requirement…"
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

      {/* Create Question Drawer */}
      {creating && (
        <CreateQuestion
          projectId={id}
          requirements={data.requirements}
          onCancel={() => setCreating(false)}
          onDone={async () => {
            setCreating(false);
            await reload();
            ok("Question added.");
          }}
          onError={(m) => fail(m)}
        />
      )}

      {/* Question List */}
      {visible.length === 0 ? (
        <EmptyState
          title={
            rows.length ? "Nothing matches this filter" : "No clarification questions yet"
          }
          body={
            rows.length
              ? "Try clearing the search query or switching status/priority filters."
              : "Questions are automatically generated from unclear and missing requirements. Run extraction in Requirements to populate them."
          }
          code="00"
          action={
            rows.length ? (
              <Button
                variant="outline"
                onClick={() => {
                  void setStatus("all");
                  void setPriorityFilter("all");
                  void setQuery("");
                }}
              >
                Reset filters
              </Button>
            ) : (
              <Link href={`/app/projects/${id}/evidence`}>
                <Button variant="outline">Open Requirements</Button>
              </Link>
            )
          }
        />
      ) : (
        <ol className="space-y-3">
          {visible.map((q, i) => {
            const prev = i > 0 ? visible[i - 1] : null;
            const next = i < visible.length - 1 ? visible[i + 1] : null;
            const canUp = Boolean(
              prev && prev.priority === q.priority && (status !== "all" || prev.status === q.status),
            );
            const canDown = Boolean(
              next && next.priority === q.priority && (status !== "all" || next.status === q.status),
            );
            return (
              <QuestionCard
                key={q.id}
                index={i}
                projectId={id}
                question={q}
                requirements={data.requirements}
                busy={busy}
                copied={copiedId === q.id}
                canMoveUp={canUp}
                canMoveDown={canDown}
                onMoveUp={() => prev && void moveQuestion(q, prev, "up")}
                onMoveDown={() => next && void moveQuestion(q, next, "down")}
                onConfirmRequirement={(reqId) => void confirmRequirement(reqId)}
                onCopy={() => void copyOne(q)}
                onPatch={patch}
                onDelete={() => void remove(q.id)}
              />
            );
          })}
        </ol>
      )}

      {/* Client Outreach Composer Modal */}
      <DialogModal
        open={outreachOpen}
        onOpenChange={setOutreachOpen}
        size="lg"
        title="Client-ready clarification message"
        description={`Prepared from ${openQuestionsForOutreach.length} open question${openQuestionsForOutreach.length === 1 ? "" : "s"} in your current queue.`}
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rule bg-surface-2/60 p-3">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setOutreachFormat("email")}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  outreachFormat === "email"
                    ? "bg-ink text-bg"
                    : "text-ink-3 hover:bg-surface hover:text-ink"
                }`}
              >
                Email format
              </button>
              <button
                type="button"
                onClick={() => setOutreachFormat("slack")}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  outreachFormat === "slack"
                    ? "bg-ink text-bg"
                    : "text-ink-3 hover:bg-surface hover:text-ink"
                }`}
              >
                Slack / Chat format
              </button>
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-ink-2">
              <input
                type="checkbox"
                checked={includeRationale}
                onChange={(e) => setIncludeRationale(e.target.checked)}
                className="h-4 w-4 rounded border-rule accent-ink"
              />
              Include &ldquo;Why this matters&rdquo;
            </label>
          </div>

          <textarea
            readOnly
            rows={10}
            value={outreachDraft}
            className={`${textareaClass} max-h-[42dvh] font-mono text-xs leading-relaxed`}
          />

          <div className="flex items-center justify-end gap-2">
            <Button variant="ghost" onClick={() => setOutreachOpen(false)}>
              Close
            </Button>
            <Button
              onClick={async () => {
                const done = await copyText(outreachDraft);
                if (done) {
                  ok("Client message copied to clipboard.");
                  setOutreachOpen(false);
                } else {
                  fail("Clipboard unavailable in this browser.");
                }
              }}
            >
              <Copy className="h-3.5 w-3.5" />
              Copy message
            </Button>
          </div>
        </div>
      </DialogModal>

      {/* Shareable Client Clarification Portal Modal */}
      <DialogModal
        open={shareOpen}
        onOpenChange={setShareOpen}
        size="lg"
        title="Client clarification portal link"
        description="Send this no-login link to your client. Answers they submit automatically land in Open Questions as client-confirmed."
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between rounded-xl border border-rule bg-surface-2/60 px-3.5 py-2.5 text-xs">
            <span className="font-medium text-ink-2">Portal status</span>
            <Badge tone={shareEnabled ? "teal" : "neutral"}>
              {shareEnabled ? "Active" : "Disabled"}
            </Badge>
          </div>

          {shareEnabled && shareToken ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-rule bg-bg p-3 font-mono text-xs break-all text-ink-2">
                {typeof window !== "undefined"
                  ? `${window.location.origin}/share/${shareToken}`
                  : `/share/${shareToken}`}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  disabled={shareBusy}
                  onClick={async () => {
                    const url = `${window.location.origin}/share/${shareToken}`;
                    const copied = await copyText(url);
                    if (copied) ok("Client portal link copied.");
                    else fail("Clipboard unavailable.");
                  }}
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy link
                </Button>
                <a
                  href={`/share/${shareToken}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Button variant="outline">
                    <ExternalLink className="h-3.5 w-3.5" />
                    Preview portal
                  </Button>
                </a>
                <Button
                  variant="outline"
                  disabled={shareBusy}
                  onClick={() => void enableShare(true)}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Rotate link
                </Button>
                <Button
                  variant="danger"
                  disabled={shareBusy}
                  onClick={() => void disableShare()}
                >
                  Disable
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-rule p-4">
              <p className="text-xs text-ink-3">
                Enable sharing to generate a private URL your client can answer without
                creating an account.
              </p>
              <Button disabled={shareBusy} onClick={() => void enableShare(false)}>
                <Share2 className="h-3.5 w-3.5" />
                {shareBusy ? "Enabling…" : "Enable & copy"}
              </Button>
            </div>
          )}
        </div>
      </DialogModal>
    </div>
  );
}

function QuestionCard({
  index,
  projectId,
  question: q,
  requirements,
  busy,
  copied,
  canMoveUp,
  canMoveDown,
  onMoveUp,
  onMoveDown,
  onConfirmRequirement,
  onCopy,
  onPatch,
  onDelete,
}: {
  index: number;
  projectId: string;
  question: Row;
  requirements: Requirement[];
  busy: boolean;
  copied: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onConfirmRequirement: (reqId: string) => void;
  onCopy: () => void;
  onPatch: (qid: string, body: Record<string, unknown>, msg: string) => Promise<boolean>;
  onDelete: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [editQuestion, setEditQuestion] = useState(q.question);
  const [editExplanation, setEditExplanation] = useState(q.explanation);
  const [editContext, setEditContext] = useState(q.context ?? "");
  const [editPriority, setEditPriority] = useState(q.priority);
  const [editReqId, setEditReqId] = useState(q.requirementId ?? "");

  const [answerDraft, setAnswerDraft] = useState(q.answer ?? "");
  const [answerOrigin, setAnswerOrigin] = useState<AnswerOrigin>(
    (q.answeredOrigin as AnswerOrigin) || "client",
  );
  const [editingAnswer, setEditingAnswer] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const startEdit = () => {
    setEditQuestion(q.question);
    setEditExplanation(q.explanation);
    setEditContext(q.context ?? "");
    setEditPriority(q.priority);
    setEditReqId(q.requirementId ?? "");
    setEditing(true);
  };

  const saveEdit = async () => {
    const saved = await onPatch(
      q.id,
      {
        question: editQuestion.trim(),
        explanation: editExplanation.trim(),
        context: editContext.trim(),
        priority: editPriority,
        requirementId: editReqId || null,
      },
      "Question updated.",
    );
    if (saved) setEditing(false);
  };

  const submitAnswer = async () => {
    const trimmed = answerDraft.trim();
    if (!trimmed) return;
    const saved = await onPatch(
      q.id,
      {
        status: "answered",
        answer: trimmed,
        answeredOrigin: answerOrigin,
      },
      answerOrigin === "client"
        ? "Answer recorded as client-confirmed."
        : "Answer recorded as team decision.",
    );
    if (saved) {
      setEditingAnswer(false);
    }
  };

  return (
    <li
      className={`rounded-2xl border p-5 shadow-[var(--shadow-sm)] transition-colors ${
        q.status === "dismissed"
          ? "border-rule/70 bg-surface opacity-65"
          : q.status === "answered"
            ? "border-teal/35 bg-teal-soft/20"
            : q.priority === "critical"
              ? "border-coral/35 bg-coral-soft/20"
              : q.priority === "high"
                ? "border-amber/30 bg-amber-soft/20"
                : "border-rule bg-surface"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-1 items-start gap-4">
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-surface-2 font-mono text-xs font-semibold text-ink-3">
            {String(index + 1).padStart(2, "0")}
          </span>

          <div className="min-w-0 flex-1">
            {/* Metadata badges */}
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={PRIORITY_TONE[q.priority as keyof typeof PRIORITY_TONE] ?? "neutral"}>
                {q.priority}
              </Badge>
              <Badge
                tone={
                  q.status === "answered"
                    ? "teal"
                    : q.status === "dismissed"
                      ? "neutral"
                      : "amber"
                }
              >
                {q.status}
              </Badge>
              {q.answeredOrigin && q.status === "answered" && (
                <span className="inline-flex items-center rounded-full bg-surface-2 px-2 py-0.5 text-[0.6875rem] font-medium text-ink-3">
                  {q.answeredOrigin === "client" ? "Client confirmed" : "Team decision"}
                </span>
              )}
              {q.requirement && (
                <Link
                  href={`/app/projects/${projectId}/evidence`}
                  className="inline-flex items-center gap-1 rounded-full border border-rule bg-surface-2/60 px-2.5 py-0.5 text-[0.6875rem] font-medium text-ink-2 transition-colors hover:border-teal hover:text-teal"
                >
                  <Link2 className="h-3 w-3 text-teal" />
                  {q.requirement.title}
                </Link>
              )}
            </div>

            {editing ? (
              <div className="mt-4 space-y-3 rounded-xl border border-rule bg-surface-2/40 p-4">
                <Field
                  label="Question"
                  htmlFor={`qq-${q.id}`}
                  hint={
                    editQuestion.trim().length < 4
                      ? `Minimum 4 characters (${editQuestion.trim().length}/400)`
                      : `${editQuestion.length}/400 characters`
                  }
                >
                  <textarea
                    id={`qq-${q.id}`}
                    rows={2}
                    maxLength={400}
                    value={editQuestion}
                    onChange={(e) => setEditQuestion(e.target.value)}
                    className={textareaClass}
                  />
                </Field>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Priority" htmlFor={`qp-${q.id}`}>
                    <select
                      id={`qp-${q.id}`}
                      value={editPriority}
                      onChange={(e) => setEditPriority(e.target.value)}
                      className={inputClass}
                    >
                      <option value="critical">Critical</option>
                      <option value="high">High</option>
                      <option value="medium">Medium</option>
                      <option value="low">Low</option>
                    </select>
                  </Field>
                  <Field label="Linked requirement" htmlFor={`qr-${q.id}`}>
                    <select
                      id={`qr-${q.id}`}
                      value={editReqId}
                      onChange={(e) => setEditReqId(e.target.value)}
                      className={inputClass}
                    >
                      <option value="">— none —</option>
                      {requirements.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.title}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
                <Field label="Why we're asking" htmlFor={`qe-${q.id}`}>
                  <textarea
                    id={`qe-${q.id}`}
                    rows={2}
                    maxLength={600}
                    value={editExplanation}
                    onChange={(e) => setEditExplanation(e.target.value)}
                    className={textareaClass}
                  />
                </Field>
                <Field label="Source context (optional)" htmlFor={`qc-${q.id}`}>
                  <input
                    id={`qc-${q.id}`}
                    maxLength={600}
                    value={editContext}
                    onChange={(e) => setEditContext(e.target.value)}
                    className={inputClass}
                    placeholder="Relevant quote or assumption from the brief…"
                  />
                </Field>
                <div className="flex gap-2">
                  <Button
                    disabled={busy || editQuestion.trim().length < 4}
                    onClick={() => void saveEdit()}
                  >
                    Save changes
                  </Button>
                  <Button variant="ghost" onClick={() => setEditing(false)}>
                    Cancel
                  </Button>
                </div>
              </div>
            ) : (
              <>
                <p className="mt-2.5 font-display text-lg font-medium leading-snug text-ink">
                  {q.question}
                </p>
                {q.explanation && (
                  <p className="mt-1.5 text-sm leading-relaxed text-ink-3">
                    {q.explanation}
                  </p>
                )}
                {q.context && (
                  <blockquote className="mt-2.5 rounded-lg border-l-2 border-rule bg-surface-2/50 px-3 py-2 font-mono text-xs leading-relaxed text-ink-3">
                    {q.context}
                  </blockquote>
                )}

                {/* Answer on file */}
                {q.status === "answered" && !editingAnswer && (
                  <div className="mt-3.5 flex flex-wrap items-start justify-between gap-3 rounded-xl border border-teal/30 bg-teal-soft/50 px-3.5 py-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="text-[0.6875rem] font-semibold uppercase tracking-wider text-teal">
                        Answer on file
                      </div>
                      <p className="mt-1 text-sm text-ink">
                        {q.answer?.trim()
                          ? q.answer
                          : "Marked as resolved without a written note."}
                      </p>
                    </div>
                    <div className="no-print flex flex-wrap items-center gap-1.5">
                      {q.requirement && q.requirement.classification !== "confirmed" && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onConfirmRequirement(q.requirement!.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-teal/40 bg-surface px-2.5 py-1 text-xs font-semibold text-teal transition-colors hover:bg-teal hover:text-bg disabled:opacity-40"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Confirm linked requirement
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setAnswerDraft(q.answer ?? "");
                          setAnswerOrigin((q.answeredOrigin as AnswerOrigin) || "client");
                          setEditingAnswer(true);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-teal hover:bg-teal/10"
                      >
                        <Pencil className="h-3 w-3" />
                        Edit answer
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* Action controls */}
        <div className="flex flex-wrap items-center gap-1.5 no-print">
          {(canMoveUp || canMoveDown) && (
            <div className="inline-flex items-center gap-0.5 rounded-lg border border-rule bg-surface p-0.5">
              <button
                type="button"
                aria-label="Move question up"
                title="Move up within priority"
                disabled={busy || !canMoveUp}
                onClick={onMoveUp}
                className="rounded-md p-1 text-ink-3 hover:bg-surface-2 hover:text-ink disabled:opacity-30"
              >
                <ArrowUp className="h-3 w-3" />
              </button>
              <button
                type="button"
                aria-label="Move question down"
                title="Move down within priority"
                disabled={busy || !canMoveDown}
                onClick={onMoveDown}
                className="rounded-md p-1 text-ink-3 hover:bg-surface-2 hover:text-ink disabled:opacity-30"
              >
                <ArrowDown className="h-3 w-3" />
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={onCopy}
            className="inline-flex items-center gap-1 rounded-lg border border-rule bg-surface px-2.5 py-1.5 text-xs font-medium text-ink-3 transition-colors hover:border-ink-4 hover:text-ink"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-teal" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => (editing ? setEditing(false) : startEdit())}
            className="inline-flex items-center gap-1 rounded-lg border border-rule bg-surface px-2.5 py-1.5 text-xs font-medium text-ink-3 transition-colors hover:border-ink-4 hover:text-ink"
          >
            <Pencil className="h-3.5 w-3.5" />
            {editing ? "Close" : "Edit"}
          </button>

          {q.status !== "dismissed" && (
            <button
              type="button"
              onClick={() =>
                void onPatch(q.id, { status: "dismissed" }, "Question dismissed.")
              }
              disabled={busy}
              className="inline-flex items-center gap-1 rounded-lg border border-rule bg-surface px-2.5 py-1.5 text-xs font-medium text-ink-3 transition-colors hover:border-coral/50 hover:text-coral disabled:opacity-40"
            >
              <XCircle className="h-3.5 w-3.5" />
              Dismiss
            </button>
          )}

          {q.status !== "open" && (
            <button
              type="button"
              onClick={() => void onPatch(q.id, { status: "open" }, "Question reopened.")}
              disabled={busy}
              className="inline-flex items-center gap-1 rounded-lg border border-rule bg-surface px-2.5 py-1.5 text-xs font-medium text-ink-3 transition-colors hover:border-amber/60 hover:text-amber disabled:opacity-40"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reopen
            </button>
          )}

          {confirmDelete ? (
            <div className="inline-flex items-center gap-1 rounded-lg border border-coral/40 bg-coral-soft/60 px-2 py-1">
              <button
                type="button"
                onClick={onDelete}
                disabled={busy}
                className="text-xs font-semibold text-coral hover:underline"
              >
                Confirm
              </button>
              <span className="text-ink-4">/</span>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="text-xs text-ink-3 hover:text-ink"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              disabled={busy}
              aria-label="Delete question"
              className="inline-flex items-center gap-1 rounded-lg border border-rule bg-surface px-2 py-1.5 text-xs font-medium text-ink-3 transition-colors hover:border-coral/50 hover:text-coral disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Inline Answer Composer (for open questions or when editing an existing answer) */}
      {(q.status === "open" || editingAnswer) && !editing && (
        <div className="mt-4 rounded-xl border border-rule bg-surface-2/40 p-3 no-print">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
            <span className="text-xs font-semibold text-ink-2">
              {editingAnswer ? "Update recorded answer" : "Record answer"}
            </span>
            <div className="flex items-center gap-1 rounded-lg border border-rule bg-surface p-0.5">
              {(
                [
                  { id: "client" as const, label: "Client reply" },
                  { id: "user" as const, label: "Team decision" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAnswerOrigin(opt.id)}
                  className={`rounded-md px-2 py-1 text-[0.6875rem] font-medium transition-colors ${
                    answerOrigin === opt.id
                      ? "bg-ink text-bg"
                      : "text-ink-3 hover:text-ink"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <input
              maxLength={4000}
              value={answerDraft}
              onChange={(e) => setAnswerDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void submitAnswer();
                }
              }}
              className={`${inputClass} flex-1 bg-surface`}
              placeholder={
                answerOrigin === "client"
                  ? "Paste what the client replied…"
                  : "Document your internal team decision…"
              }
            />
            <div className="flex items-center gap-2">
              <Button
                disabled={busy || !answerDraft.trim()}
                onClick={() => void submitAnswer()}
              >
                <Send className="h-3.5 w-3.5" />
                Save answer
              </Button>
              {editingAnswer && (
                <Button
                  variant="ghost"
                  onClick={() => setEditingAnswer(false)}
                >
                  Cancel
                </Button>
              )}
              {!editingAnswer && q.status === "open" && (
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() =>
                    void onPatch(
                      q.id,
                      { status: "answered", answeredOrigin: answerOrigin },
                      "Marked as answered.",
                    )
                  }
                >
                  Mark answered
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
    </li>
  );
}

function CreateQuestion({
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
  const [question, setQuestion] = useState("");
  const [explanation, setExplanation] = useState("");
  const [context, setContext] = useState("");
  const [priority, setPriority] = useState("high");
  const [requirementId, setRequirementId] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    try {
      await api(`/api/projects/${projectId}/questions`, {
        json: {
          question,
          explanation,
          context,
          priority,
          requirementId: requirementId || null,
        },
      });
      onDone();
    } catch (e) {
      onError(e instanceof ClientApiError ? e.message : "Could not add the question.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-teal/40 bg-surface p-5 shadow-[var(--shadow-sm)] no-print">
      <div className="flex items-center justify-between gap-2">
        <div className="label text-teal">New clarification question</div>
        <button
          type="button"
          onClick={onCancel}
          className="text-xs text-ink-3 hover:text-ink"
        >
          Close
        </button>
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <Field
          label="Question"
          htmlFor="nq-q"
          hint={
            question.trim().length < 4
              ? `Minimum 4 characters (${question.trim().length}/400)`
              : `${question.length}/400 characters`
          }
        >
          <textarea
            id="nq-q"
            rows={3}
            maxLength={400}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            className={textareaClass}
            placeholder="What do you need the client to decide?"
          />
        </Field>
        <div className="space-y-3">
          <Field label="Priority" htmlFor="nq-p">
            <select
              id="nq-p"
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
              className={inputClass}
            >
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </Field>
          <Field label="Related requirement" htmlFor="nq-r">
            <select
              id="nq-r"
              value={requirementId}
              onChange={(e) => setRequirementId(e.target.value)}
              className={inputClass}
            >
              <option value="">— none —</option>
              {requirements.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <Field label="Why this matters" htmlFor="nq-e">
          <textarea
            id="nq-e"
            rows={2}
            maxLength={600}
            value={explanation}
            onChange={(e) => setExplanation(e.target.value)}
            className={textareaClass}
            placeholder="Explain the downstream impact on timeline, architecture, or scope…"
          />
        </Field>
        <Field label="Source context (optional)" htmlFor="nq-c">
          <textarea
            id="nq-c"
            rows={2}
            maxLength={600}
            value={context}
            onChange={(e) => setContext(e.target.value)}
            className={textareaClass}
            placeholder="Relevant excerpt or ambiguity from the brief…"
          />
        </Field>
      </div>
      <div className="mt-4 flex gap-2">
        <Button onClick={submit} disabled={busy || question.trim().length < 4}>
          {busy ? "Saving…" : "Add question"}
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
