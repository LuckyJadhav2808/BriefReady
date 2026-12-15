"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  Activity,
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  FileCheck2,
  FolderKanban,
  HelpCircle,
  ListChecks,
  MessageSquareMore,
  Plus,
  Printer,
  Settings2,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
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
import { api, ClientApiError, copyText } from "@/lib/client";
import { useProject } from "@/lib/use-project";
import { deliverableProgress } from "@/lib/brief";
import { ScopeClarityRing } from "@/components/app/scope-clarity-ring";

function formatActivityLabel(action: string): string {
  return action
    .replace(/\./g, " · ")
    .replace(/_/g, " ");
}

export default function DossierPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data, loading, error, reload } = useProject(id);
  const { node, ok, error: fail } = useToast();

  const [editingMeta, setEditingMeta] = useState(false);
  const [projName, setProjName] = useState("");
  const [projClient, setProjClient] = useState("");
  const [projStatus, setProjStatus] = useState<"draft" | "in_review" | "approved">("draft");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [newHwLabel, setNewHwLabel] = useState("");
  const [newHwCategory, setNewHwCategory] = useState<"asset" | "access" | "content" | "decision">("asset");
  const [hwBusy, setHwBusy] = useState(false);
  const [historyTab, setHistoryTab] = useState<"activity" | "runs">("activity");

  if (loading) {
    return (
      <div className="flex items-center gap-3 py-16 text-ink-3">
        <Spinner /> Loading project overview…
      </div>
    );
  }
  if (error || !data) {
    return (
      <EmptyState
        title="Could not open this project"
        body={error ?? "Unknown error."}
        code="404"
      />
    );
  }

  const {
    project,
    sources,
    requirements,
    questions,
    deliverables,
    baselines,
    checklistItems,
    runs,
    activity,
  } = data;

  const hwReadyCount = checklistItems.filter((c) => c.status !== "pending").length;
  const hwPercent = checklistItems.length
    ? Math.round((hwReadyCount / checklistItems.length) * 100)
    : 0;

  const suggestHomework = async () => {
    setHwBusy(true);
    try {
      const res = await api<{ createdCount: number }>(`/api/projects/${id}/checklist`, {
        method: "POST",
        json: { action: "suggest" },
      });
      await reload();
      ok(
        res.createdCount > 0
          ? `Added ${res.createdCount} client homework items.`
          : "All suggested items are already on the checklist.",
      );
    } catch (e) {
      fail(e instanceof ClientApiError ? e.message : "Could not suggest items.");
    } finally {
      setHwBusy(false);
    }
  };

  const addHomework = async () => {
    if (newHwLabel.trim().length < 2) return;
    setHwBusy(true);
    try {
      await api(`/api/projects/${id}/checklist`, {
        method: "POST",
        json: { label: newHwLabel.trim(), category: newHwCategory },
      });
      setNewHwLabel("");
      await reload();
      ok("Client homework item added.");
    } catch (e) {
      fail(e instanceof ClientApiError ? e.message : "Could not add item.");
    } finally {
      setHwBusy(false);
    }
  };

  const toggleHomeworkVerified = async (cid: string, currentStatus: string) => {
    setHwBusy(true);
    try {
      await api(`/api/projects/${id}/checklist/${cid}`, {
        method: "PATCH",
        json: { status: currentStatus === "verified" ? "pending" : "verified" },
      });
      await reload();
    } catch (e) {
      fail(e instanceof ClientApiError ? e.message : "Could not update item.");
    } finally {
      setHwBusy(false);
    }
  };

  const deleteHomework = async (cid: string) => {
    setHwBusy(true);
    try {
      await api(`/api/projects/${id}/checklist/${cid}`, { method: "DELETE" });
      await reload();
    } catch (e) {
      fail(e instanceof ClientApiError ? e.message : "Could not remove item.");
    } finally {
      setHwBusy(false);
    }
  };

  const byClass = (c: string) => requirements.filter((r) => r.classification === c);
  const confirmedCount = byClass("confirmed").length;
  const unclearCount = byClass("unclear").length;
  const missingCount = byClass("missing").length;
  const openQuestions = questions.filter((q) => q.status === "open");
  const answeredQuestions = questions.filter((q) => q.status === "answered");
  const { done: delDone, total: delTotal, percent: delPercent } =
    deliverableProgress(deliverables);

  const readiness = [
    {
      label: "Source request logged",
      done: sources.length > 0,
      meta: sources.length > 0 ? `${sources[0].content.length} chars` : "Missing",
      href: `/app/projects/${id}/evidence`,
    },
    {
      label: "Requirements traced",
      done: requirements.length > 0,
      meta: `${confirmedCount} confirmed · ${unclearCount + missingCount} open`,
      href: `/app/projects/${id}/evidence`,
    },
    {
      label: "Clarifications resolved",
      done: requirements.length > 0 && openQuestions.length === 0,
      meta: openQuestions.length === 0 ? "All resolved" : `${openQuestions.length} open`,
      href: `/app/projects/${id}/questions`,
    },
    {
      label: "Project brief saved",
      done: Boolean(data.brief),
      meta: data.brief ? `${(data.brief.sections as unknown[]).length} sections` : "Not built",
      href: `/app/projects/${id}/brief`,
    },
    {
      label: "Baseline locked & ScopeGuard active",
      done: baselines.length > 0,
      meta: baselines.length > 0 ? `v${baselines[0].version} locked` : "Pending approval",
      href: baselines.length > 0 ? `/app/projects/${id}/scopeguard` : `/app/projects/${id}/baseline`,
    },
  ];
  const readinessDone = readiness.filter((r) => r.done).length;
  const readinessPct = Math.round((readinessDone / readiness.length) * 100);
  const nextStep = readiness.find((r) => !r.done) ?? readiness[readiness.length - 1];

  const reanalyze = async () => {
    setBusy(true);
    try {
      await api(`/api/projects/${id}/analyze`, { method: "POST", json: {} });
      await reload();
      ok("Analysis complete. Requirements, questions, and deliverables refreshed.");
    } catch (e) {
      fail(e instanceof ClientApiError ? e.message : "Could not run analysis.");
    } finally {
      setBusy(false);
    }
  };

  const openSettings = () => {
    setProjName(project.name);
    setProjClient(project.client);
    setProjStatus(
      project.status === "approved" || project.status === "in_review"
        ? project.status
        : "draft",
    );
    setConfirmDelete(false);
    setEditingMeta(true);
  };

  const totalReqs = requirements.length || 1;
  const pctConfirmed = (confirmedCount / totalReqs) * 100;
  const pctUnclear = (unclearCount / totalReqs) * 100;
  const pctMissing = (missingCount / totalReqs) * 100;

  return (
    <div className="space-y-6">
      {node}

      {/* 1. Compact Overview Action Toolbar (project name & status live in sticky ProjectLayout bar above) */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rule bg-surface px-4 py-3 shadow-[var(--shadow-sm)]">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="label text-ink-4">Overview</span>
          <span className="text-xs font-medium text-ink-2">
            {readinessDone} of {readiness.length} milestones complete
          </span>
          <InfoTooltip label="Review scope clarity, inspect the original client request, track client homework, or run AI extraction.">
            <button
              type="button"
              aria-label="About project overview"
              className="inline-flex h-5 w-5 items-center justify-center rounded-full text-ink-4 hover:bg-surface-2 hover:text-ink"
            >
              <HelpCircle className="h-3.5 w-3.5" />
            </button>
          </InfoTooltip>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <Button variant="outline" onClick={() => void reanalyze()} disabled={busy || sources.length === 0}>
            <Sparkles className="h-3.5 w-3.5" />
            {busy ? "Analyzing…" : "Run AI analysis"}
          </Button>
          <Button variant="outline" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" />
            Print
          </Button>
          <Button variant="outline" onClick={openSettings}>
            <Settings2 className="h-3.5 w-3.5" />
            Settings
          </Button>
          <Link href={nextStep.href}>
            <Button>
              {readinessDone === readiness.length
                ? "Open Scope Check"
                : `Next: ${nextStep.label}`}
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>
      </div>

      {/* 2. 4-Card KPI Strip */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Link
          href={`/app/projects/${id}/evidence`}
          className="group flex flex-col justify-between rounded-2xl border border-teal/30 bg-teal-soft/45 p-4 transition-all hover:border-teal hover:shadow-[var(--shadow-sm)]"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-ink-3">
              Requirements
            </span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-teal-soft text-teal">
              <FileCheck2 className="h-3.5 w-3.5" />
            </span>
          </div>
          <div className="mt-3">
            <div className="font-display text-2xl font-semibold text-ink">
              {requirements.length}
            </div>
            <div className="mt-2 flex h-1.5 w-full overflow-hidden rounded-full bg-bg/80">
              {requirements.length > 0 && (
                <>
                  <div style={{ width: `${pctConfirmed}%` }} className="bg-teal" />
                  <div style={{ width: `${pctUnclear}%` }} className="bg-amber" />
                  <div style={{ width: `${pctMissing}%` }} className="bg-coral" />
                </>
              )}
            </div>
            <div className="mt-2 text-[0.6875rem] text-ink-3">
              {confirmedCount} confirmed · {unclearCount} unclear · {missingCount} missing
            </div>
          </div>
        </Link>

        <Link
          href={`/app/projects/${id}/questions`}
          className="group flex flex-col justify-between rounded-2xl border border-amber/30 bg-amber-soft/45 p-4 transition-all hover:border-amber hover:shadow-[var(--shadow-sm)]"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-ink-3">
              Open Questions
            </span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-soft text-amber">
              <MessageSquareMore className="h-3.5 w-3.5" />
            </span>
          </div>
          <div className="mt-3">
            <div className="font-display text-2xl font-semibold text-ink">
              {openQuestions.length}
            </div>
            <div className="mt-2 text-[0.6875rem] text-ink-3">
              {answeredQuestions.length} answered · {questions.length} total tracked
            </div>
          </div>
        </Link>

        <Link
          href={`/app/projects/${id}/deliverables`}
          className="group flex flex-col justify-between rounded-2xl border border-lavender/30 bg-lavender-soft/45 p-4 transition-all hover:border-lavender hover:shadow-[var(--shadow-sm)]"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-ink-3">
              Deliverables
            </span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-lavender-soft text-lavender">
              <FolderKanban className="h-3.5 w-3.5" />
            </span>
          </div>
          <div className="mt-3">
            <div className="flex items-baseline justify-between">
              <span className="font-display text-2xl font-semibold text-ink">
                {delDone} / {delTotal}
              </span>
              <span className="mono text-xs font-semibold text-ink-3">{delPercent}%</span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-bg/80">
              <div
                className="h-full rounded-full bg-lavender transition-all"
                style={{ width: `${delPercent}%` }}
              />
            </div>
            <div className="mt-2 text-[0.6875rem] text-ink-3">Open Kanban board →</div>
          </div>
        </Link>

        <Link
          href={
            baselines.length
              ? `/app/projects/${id}/scopeguard`
              : `/app/projects/${id}/baseline`
          }
          className="group flex flex-col justify-between rounded-2xl border border-rule bg-surface p-4 transition-all hover:border-ink-4 hover:shadow-[var(--shadow-sm)]"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-ink-3">
              Baseline &amp; Guard
            </span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-surface-2 text-ink-2">
              <ShieldCheck className="h-3.5 w-3.5" />
            </span>
          </div>
          <div className="mt-3">
            <div className="font-display text-2xl font-semibold text-ink">
              {baselines.length ? `v${baselines[0].version}` : "Draft"}
            </div>
            <div className="mt-2 text-[0.6875rem] text-ink-3">
              {baselines.length
                ? `Locked ${new Date(baselines[0].approvedAt).toISOString().slice(0, 10)}`
                : "Approve baseline to unlock ScopeGuard →"}
            </div>
          </div>
        </Link>
      </section>

      {/* 3. Main 2-Column Command Center */}
      <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
        {/* Left: Workflow Readiness + Original Client Request */}
        <div className="min-w-0 space-y-6">
          {/* Workflow Readiness Checklist */}
          <section className="rounded-2xl border border-rule bg-surface p-6 shadow-[var(--shadow-sm)]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule pb-3">
              <div className="flex items-center gap-2">
                <ListChecks className="h-4 w-4 text-teal" />
                <div>
                  <div className="label text-ink-4">Workflow readiness</div>
                  <p className="mt-0.5 text-xs text-ink-3">
                    {readinessDone} of {readiness.length} milestones complete
                  </p>
                </div>
              </div>
              <Badge tone={readinessDone === readiness.length ? "teal" : "amber"}>
                {readinessPct}% ready
              </Badge>
            </div>

            <div className="mt-4">
              <ScopeClarityRing
                confirmed={confirmedCount}
                unclear={unclearCount}
                missing={missingCount}
                onAnalyze={() => void reanalyze()}
                analyzing={busy}
              />
            </div>

            {/* Compact horizontal 5-node milestone track */}
            <div className="mt-4 grid grid-cols-2 gap-2 border-t border-rule pt-4 sm:grid-cols-5">
              {readiness.map((step, i) => (
                <Link
                  key={step.label}
                  href={step.href}
                  title={`${step.label}: ${step.meta}`}
                  className={`group flex flex-col justify-between rounded-xl border p-2.5 text-left transition-colors ${
                    step.done
                      ? "border-teal/30 bg-teal-soft/35 hover:border-teal"
                      : "border-rule bg-bg hover:border-ink-4"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className={`mono flex h-5 w-5 items-center justify-center rounded-full text-[0.625rem] font-bold ${
                        step.done
                          ? "bg-teal text-bg"
                          : "bg-surface-2 text-ink-4"
                      }`}
                    >
                      {step.done ? <Check className="h-3 w-3" /> : i + 1}
                    </span>
                    <span className="text-[0.625rem] text-ink-4 group-hover:text-teal">→</span>
                  </div>
                  <div className="mt-2 truncate text-xs font-semibold text-ink">
                    {["Source", "Requirements", "Questions", "Brief", "Baseline"][i]}
                  </div>
                  <div className="mt-0.5 truncate text-[0.625rem] text-ink-3">
                    {step.meta}
                  </div>
                </Link>
              ))}
            </div>
          </section>

          {/* Original Client Request */}
          <section className="rounded-2xl border border-rule bg-surface p-6 shadow-[var(--shadow-sm)]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule pb-3">
              <div>
                <div className="label text-ink-4">Original client request · immutable</div>
                <p className="mt-1 text-xs text-ink-3">
                  The verbatim source text every requirement, deliverable, and baseline
                  traces back to.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 no-print">
                <span className="mono text-[0.625rem] text-ink-4">
                  {sources[0]?.content.length ?? 0} chars
                </span>
                {sources[0] && (
                  <button
                    type="button"
                    onClick={async () => {
                      const copied = await copyText(sources[0].content);
                      if (copied) ok("Original request copied.");
                      else fail("Clipboard unavailable.");
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-rule bg-surface-2 px-2.5 py-1.5 text-[0.6875rem] font-semibold text-ink-2 transition-colors hover:border-ink hover:text-ink"
                  >
                    <Copy className="h-3 w-3" />
                    Copy source
                  </button>
                )}
                <Link
                  href={`/app/projects/${id}/evidence`}
                  className="rounded-lg border border-rule bg-bg px-3 py-1.5 text-[0.6875rem] font-semibold text-ink-2 transition-colors hover:border-teal hover:text-teal"
                >
                  Inspect requirements →
                </Link>
              </div>
            </div>

            {sources.length === 0 ? (
              <div className="mt-6">
                <EmptyState
                  title="No client request on file"
                  body="This project has no source text yet, so nothing can be evidenced. Add the original request to continue."
                  code="SRC"
                  action={
                    <Link href="/app/projects/new">
                      <Button variant="outline">Create a project with a request</Button>
                    </Link>
                  }
                />
              </div>
            ) : (
              <>
                <div className="mt-4 max-h-80 overflow-y-auto rounded-xl border border-rule border-l-4 border-l-teal bg-bg px-5 py-4">
                  <div className="label mb-2 text-ink-4">{sources[0].label}</div>
                  <p className="whitespace-pre-wrap font-mono text-[0.85rem] leading-[1.85] text-ink-2">
                    {sources[0].content}
                  </p>
                </div>
                {sources.length > 1 && (
                  <details className="mt-3 rounded-xl border border-rule bg-bg">
                    <summary className="cursor-pointer px-4 py-2.5 text-xs font-medium text-ink-3">
                      {sources.length - 1} additional client message(s) recorded
                    </summary>
                    <div className="space-y-3 border-t border-rule p-4">
                      {sources.slice(1).map((s) => (
                        <div key={s.id}>
                          <div className="label text-ink-4">{s.label}</div>
                          <p className="mt-1 whitespace-pre-wrap font-mono text-xs leading-relaxed text-ink-3">
                            {s.content}
                          </p>
                        </div>
                      ))}
                    </div>
                  </details>
                )}
              </>
            )}
          </section>
        </div>

        {/* Right: Client Homework & Tabbed Activity/Runs */}
        <div className="min-w-0 space-y-6">
          <section className="rounded-2xl border border-rule bg-surface p-6 shadow-[var(--shadow-sm)]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule pb-3">
              <div className="flex items-center gap-2">
                <ClipboardList className="h-4 w-4 text-amber" />
                <span className="label text-ink-4">Client homework &amp; kickoff</span>
              </div>
              <div className="flex items-center gap-2">
                {checklistItems.length > 0 && (
                  <Badge tone={hwPercent === 100 ? "teal" : "amber"}>
                    {hwPercent}% ready ({hwReadyCount}/{checklistItems.length})
                  </Badge>
                )}
                <Button
                  variant="ghost"
                  disabled={hwBusy}
                  onClick={() => void suggestHomework()}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Suggest
                </Button>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              <input
                type="text"
                maxLength={160}
                value={newHwLabel}
                onChange={(e) => setNewHwLabel(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void addHomework();
                  }
                }}
                placeholder="Add item needed from client (e.g. Figma link)…"
                className={`${inputClass} min-w-0 w-full sm:flex-1`}
              />
              <select
                value={newHwCategory}
                onChange={(e) =>
                  setNewHwCategory(
                    e.target.value as "asset" | "access" | "content" | "decision",
                  )
                }
                className="rounded-xl border border-rule bg-surface-2 px-3 py-2 text-xs font-medium text-ink focus:border-teal focus:outline-none"
              >
                <option value="asset">Asset</option>
                <option value="access">Access</option>
                <option value="content">Content</option>
                <option value="decision">Decision</option>
              </select>
              <Button
                variant="outline"
                disabled={hwBusy || newHwLabel.trim().length < 2}
                onClick={() => void addHomework()}
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </Button>
            </div>

            {checklistItems.length === 0 ? (
              <p className="mt-3 text-xs text-ink-4">
                No client prerequisites tracked yet. Click <strong>Suggest</strong> to
                auto-populate from missing scope items, or add one above. Clients can
                submit these directly via your{" "}
                <Link
                  href={`/app/projects/${id}/questions`}
                  className="font-medium text-teal underline"
                >
                  Share client link
                </Link>
                .
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {checklistItems.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-rule/80 bg-bg px-3 py-2.5 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-medium text-ink">{item.label}</span>
                        <Badge tone="neutral">{item.category}</Badge>
                        <Badge
                          tone={
                            item.status === "verified"
                              ? "teal"
                              : item.status === "submitted"
                                ? "lavender"
                                : "amber"
                          }
                        >
                          {item.status}
                        </Badge>
                      </div>
                      {item.clientValue && (
                        <p className="mt-1 truncate font-mono text-[0.6875rem] text-teal">
                          {item.clientValue}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        disabled={hwBusy}
                        title={
                          item.status === "verified" ? "Mark pending" : "Mark verified"
                        }
                        onClick={() => void toggleHomeworkVerified(item.id, item.status)}
                        className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border transition ${
                          item.status === "verified"
                            ? "border-teal/40 bg-teal-soft text-teal"
                            : "border-rule bg-surface text-ink-3 hover:text-ink"
                        }`}
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={hwBusy}
                        title="Remove item"
                        onClick={() => void deleteHomework(item.id)}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-rule bg-surface text-ink-4 hover:border-coral/40 hover:text-coral"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Combined Tabbed Card: Activity | AI Runs */}
          <section className="rounded-2xl border border-rule bg-surface p-6 shadow-[var(--shadow-sm)]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule pb-3">
              <div className="inline-flex rounded-xl border border-rule bg-surface-2 p-0.5">
                <button
                  type="button"
                  onClick={() => setHistoryTab("activity")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition ${
                    historyTab === "activity"
                      ? "bg-surface text-ink shadow-[var(--shadow-sm)]"
                      : "text-ink-3 hover:text-ink"
                  }`}
                >
                  <Activity className="h-3.5 w-3.5 text-lavender" />
                  Activity ({activity?.length ?? 0})
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryTab("runs")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition ${
                    historyTab === "runs"
                      ? "bg-surface text-ink shadow-[var(--shadow-sm)]"
                      : "text-ink-3 hover:text-ink"
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5 text-amber" />
                  AI Runs ({runs.length})
                </button>
              </div>
            </div>

            {historyTab === "activity" ? (
              !activity || activity.length === 0 ? (
                <p className="mt-4 text-xs text-ink-4">
                  No activity logged yet. Actions across requirements, questions,
                  deliverables, and baselines appear here.
                </p>
              ) : (
                <ul className="mt-3 max-h-72 space-y-2.5 overflow-y-auto pr-1">
                  {activity.slice(0, 12).map((ev) => (
                    <li
                      key={ev.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-rule/70 bg-bg px-3 py-2 text-xs"
                    >
                      <span className="font-medium capitalize text-ink-2">
                        {formatActivityLabel(ev.action)}
                      </span>
                      <span className="mono shrink-0 text-[0.625rem] text-ink-4">
                        {new Date(ev.createdAt).toISOString().slice(5, 16).replace("T", " ")}
                      </span>
                    </li>
                  ))}
                </ul>
              )
            ) : runs.length === 0 ? (
              <p className="mt-4 text-xs text-ink-4">
                No analysis runs recorded yet. Click Run AI analysis above to extract
                structured scope.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-rule">
                {(
                  runs as {
                    id: string;
                    provider: string;
                    model: string;
                    createdAt: string;
                    durationMs: number;
                  }[]
                ).map((r, i) => (
                  <li
                    key={r.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                  >
                    <span className="mono text-ink-2">
                      run_{String(runs.length - i).padStart(2, "0")} · {r.provider}/
                      {r.model}
                    </span>
                    <span className="mono text-ink-4">{r.durationMs}ms</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      {/* Project Settings Modal */}
      <DialogModal
        open={editingMeta}
        onOpenChange={setEditingMeta}
        title="Project settings"
        description="Rename this project, update the client or status, or permanently delete it."
      >
        <div className="space-y-4">
          <Field label="Project name" htmlFor="dp-name">
            <input
              id="dp-name"
              value={projName}
              onChange={(e) => setProjName(e.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="Client" htmlFor="dp-client">
            <input
              id="dp-client"
              value={projClient}
              onChange={(e) => setProjClient(e.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="Workflow status" htmlFor="dp-status">
            <select
              id="dp-status"
              value={projStatus}
              onChange={(e) =>
                setProjStatus(e.target.value as "draft" | "in_review" | "approved")
              }
              className={inputClass}
            >
              <option value="draft">Draft</option>
              <option value="in_review">In review</option>
              <option value="approved">Baseline approved</option>
            </select>
          </Field>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-rule pt-4">
            {confirmDelete ? (
              <div className="flex items-center gap-2">
                <Button
                  variant="danger"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await api(`/api/projects/${id}`, { method: "DELETE" });
                      router.push("/app/projects");
                      router.refresh();
                    } catch (e) {
                      fail(
                        e instanceof ClientApiError
                          ? e.message
                          : "Could not delete project.",
                      );
                      setBusy(false);
                    }
                  }}
                >
                  {busy ? "Deleting…" : "Confirm delete"}
                </Button>
                <Button variant="ghost" onClick={() => setConfirmDelete(false)}>
                  Keep
                </Button>
              </div>
            ) : (
              <Button
                variant="danger"
                disabled={busy}
                onClick={() => setConfirmDelete(true)}
              >
                Delete project
              </Button>
            )}

            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => setEditingMeta(false)}>
                Cancel
              </Button>
              <Button
                disabled={busy || projName.trim().length < 2}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await api(`/api/projects/${id}`, {
                      method: "PATCH",
                      json: {
                        name: projName.trim(),
                        client: projClient.trim(),
                        status: projStatus,
                      },
                    });
                    await reload();
                    router.refresh();
                    setEditingMeta(false);
                    ok("Project updated.");
                  } catch (e) {
                    fail(
                      e instanceof ClientApiError
                        ? e.message
                        : "Could not update project.",
                    );
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Save changes
              </Button>
            </div>
          </div>
        </div>
      </DialogModal>
    </div>
  );
}
