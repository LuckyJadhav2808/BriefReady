"use client";

import { useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useReactToPrint } from "react-to-print";
import {
  ArrowRight,
  CheckCircle2,
  FileText,
  History,
  Lock,
  Printer,
  ShieldCheck,
} from "lucide-react";
import { api, ClientApiError } from "@/lib/client";
import {
  Badge,
  Button,
  DialogModal,
  EmptyState,
  Field,
  Spinner,
  textareaClass,
  useToast,
} from "@/components/ui";
const DiffView = dynamic(
  () => import("@/components/ui/diff-view").then((m) => m.DiffView),
  { ssr: false },
);
import { useProject } from "@/lib/use-project";

export default function BaselinePage() {
  const { id } = useParams<{ id: string }>();
  const { data, loading, error, reload } = useProject(id);
  const { node, ok, error: fail } = useToast();

  const [note, setNote] = useState("");
  const [ack, setAck] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [inspectedVersion, setInspectedVersion] = useState<number | null>(null);
  const printRef = useRef<HTMLDivElement>(null);
  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: "Baseline Approval",
  });

  if (loading)
    return (
      <div className="flex items-center gap-3 py-16 text-ink-3">
        <Spinner /> Preparing the approval view…
      </div>
    );
  if (error || !data)
    return <EmptyState title="Could not load the baseline" body={error ?? ""} code="ERR" />;

  const { requirements, deliverables, criteria, brief, baselines } = data;
  const openQuestions = data.questions.filter((q) => q.status === "open");
  const source = data.sources[0];
  const confirmed = requirements.filter((r) => r.classification === "confirmed");
  const unclear = requirements.filter((r) => r.classification === "unclear");
  const missing = requirements.filter((r) => r.classification === "missing");
  const latest = baselines[0];

  const approve = async () => {
    setBusy(true);
    try {
      await api(`/api/projects/${id}/baseline`, {
        json: { note, acknowledge: true },
      });
      await reload();
      setConfirming(false);
      setNote("");
      setAck(false);
      ok("Baseline approved and locked.");
    } catch (e) {
      fail(e instanceof ClientApiError ? e.message : "Approval failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div ref={printRef} className="space-y-5">
      {node}

      {/* Unified Compact Header */}
      <section className="no-print rounded-2xl border border-rule bg-surface px-4 py-4 shadow-[var(--shadow-sm)] sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-xl font-semibold tracking-tight text-ink sm:text-2xl">
                Approved Baseline
              </h1>
              <Badge tone={latest ? "teal" : "amber"}>
                {latest ? `v${latest.version} Locked` : "Pending approval"}
              </Badge>
            </div>
            <p className="mt-0.5 text-xs text-ink-3 sm:text-sm">
              {latest
                ? "Your immutable reference snapshot is locked. Run Scope Check on new client requests or lock a new revision."
                : "Review scope readiness below and lock an immutable snapshot to unlock Scope Check."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={() => handlePrint()}>
              <Printer className="h-3.5 w-3.5" />
              <span>Print / PDF</span>
            </Button>
            {latest && (
              <Link href={`/app/projects/${id}/scopeguard`}>
                <Button variant="outline">
                  <ShieldCheck className="h-3.5 w-3.5 text-teal" />
                  <span>Scope Check</span>
                </Button>
              </Link>
            )}
            <Button onClick={() => setConfirming(true)} disabled={!brief || !source}>
              <Lock className="h-3.5 w-3.5" />
              <span>{latest ? `Lock v${latest.version + 1}` : "Approve & lock"}</span>
            </Button>
          </div>
        </div>
      </section>

      {/* Clean 2-Column Workspace: Readiness Checklist (Left) + Version History (Right) */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:items-start">
        {/* Left: Readiness & Snapshot Contents (zero duplicate rows) */}
        <section className="min-w-0 rounded-2xl border border-rule bg-surface p-5 shadow-[var(--shadow-sm)] sm:p-6">
          <div className="flex items-center justify-between border-b border-rule pb-3">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-teal" />
              <h2 className="font-display text-base font-semibold text-ink sm:text-lg">
                Snapshot readiness
              </h2>
            </div>
            <span className="text-xs text-ink-4">Click any tile to resolve</span>
          </div>

          {/* 4 Clickable Readiness Tiles */}
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Link
              href={`/app/projects/${id}/evidence?status=confirmed`}
              className="rounded-xl border border-teal/30 bg-teal-soft/50 p-3.5 transition-colors hover:border-teal"
            >
              <div className="font-display text-2xl font-semibold text-teal">
                {confirmed.length}
              </div>
              <div className="mt-1 text-xs font-semibold text-ink">Confirmed</div>
              <div className="text-[0.6875rem] text-ink-3">Locked scope</div>
            </Link>
            <Link
              href={`/app/projects/${id}/evidence?status=unclear`}
              className="rounded-xl border border-amber/30 bg-amber-soft/50 p-3.5 transition-colors hover:border-amber"
            >
              <div className="font-display text-2xl font-semibold text-amber">
                {unclear.length}
              </div>
              <div className="mt-1 text-xs font-semibold text-ink">Unclear</div>
              <div className="text-[0.6875rem] text-ink-3">Needs clarity</div>
            </Link>
            <Link
              href={`/app/projects/${id}/evidence?status=missing`}
              className="rounded-xl border border-coral/30 bg-coral-soft/50 p-3.5 transition-colors hover:border-coral"
            >
              <div className="font-display text-2xl font-semibold text-coral">
                {missing.length}
              </div>
              <div className="mt-1 text-xs font-semibold text-ink">Missing</div>
              <div className="text-[0.6875rem] text-ink-3">Absent gaps</div>
            </Link>
            <Link
              href={`/app/projects/${id}/questions`}
              className={`rounded-xl border p-3.5 transition-colors ${
                openQuestions.length > 0
                  ? "border-lavender/35 bg-lavender-soft/50 hover:border-lavender"
                  : "border-teal/30 bg-teal-soft/50 hover:border-teal"
              }`}
            >
              <div
                className={`font-display text-2xl font-semibold ${
                  openQuestions.length > 0 ? "text-lavender" : "text-teal"
                }`}
              >
                {openQuestions.length}
              </div>
              <div className="mt-1 text-xs font-semibold text-ink">Open Qs</div>
              <div className="text-[0.6875rem] text-ink-3">
                {openQuestions.length > 0 ? "Awaiting client" : "All answered"}
              </div>
            </Link>
          </div>

          {/* Included Artifacts */}
          <div className="mt-4 divide-y divide-rule rounded-xl border border-rule bg-bg">
            <Link
              href={`/app/projects/${id}/brief`}
              className="group flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-surface-2/60"
            >
              <div className="flex items-center gap-2.5">
                <FileText className="h-4 w-4 text-ink-4 group-hover:text-teal" />
                <span className="text-sm font-medium text-ink">Project Brief</span>
              </div>
              <div className="flex items-center gap-2 text-xs text-ink-3">
                <span className="mono">{(brief?.sections as unknown[])?.length ?? 0} sections</span>
                <ArrowRight className="h-3.5 w-3.5 text-ink-4 group-hover:text-teal" />
              </div>
            </Link>
            <Link
              href={`/app/projects/${id}/deliverables`}
              className="group flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-surface-2/60"
            >
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-ink-4 group-hover:text-teal" />
                <span className="text-sm font-medium text-ink">Deliverables &amp; Criteria</span>
              </div>
              <div className="flex items-center gap-2 text-xs text-ink-3">
                <span className="mono">
                  {deliverables.length} items · {criteria.length} criteria
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-ink-4 group-hover:text-teal" />
              </div>
            </Link>
          </div>

          {/* Collapsible Original Request Reference */}
          <details className="mt-4 rounded-xl border border-rule bg-bg">
            <summary className="cursor-pointer px-4 py-2.5 text-xs font-medium text-ink-3 hover:text-ink">
              Original client request {source ? `(${source.content.length} chars · locked in snapshot)` : "(missing)"}
            </summary>
            <div className="border-t border-rule px-4 py-3">
              {source ? (
                <p className="max-h-40 overflow-y-auto whitespace-pre-wrap font-mono text-xs leading-relaxed text-ink-3">
                  {source.content}
                </p>
              ) : (
                <p className="text-xs text-coral">
                  No source request on file — approval is blocked.
                </p>
              )}
            </div>
          </details>

          {!brief && (
            <p className="mt-3 text-xs text-coral">
              No brief generated yet. Run analysis in Requirements before locking a baseline.
            </p>
          )}
        </section>

        {/* Right: Version History & Snapshot Diffs */}
        <section className="min-w-0 rounded-2xl border border-rule bg-surface p-5 shadow-[var(--shadow-sm)] sm:p-6">
          <div className="flex items-center justify-between border-b border-rule pb-3">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-lavender" />
              <h2 className="font-display text-base font-semibold text-ink sm:text-lg">
                Version history
              </h2>
            </div>
            <span className="mono text-xs text-ink-4">
              {baselines.length} {baselines.length === 1 ? "snapshot" : "snapshots"}
            </span>
          </div>

          {baselines.length === 0 ? (
            <div className="mt-4 space-y-4">
              <p className="text-xs leading-relaxed text-ink-3 sm:text-sm">
                No baseline locked yet. Locking creates a permanent, timestamped record of your brief, requirements, deliverables, and original request.
              </p>
              <ul className="space-y-1.5 rounded-xl border border-rule bg-bg p-4 text-xs text-ink-3">
                <li>• Freezes scope as your reference contract</li>
                <li>• Unlocks Scope Check to detect client scope creep</li>
                <li>• Future changes create v2 instead of overwriting v1</li>
              </ul>
            </div>
          ) : (
            <ul className="mt-4 space-y-4">
              {(
                baselines as unknown as {
                  id: string;
                  version: number;
                  title: string;
                  note: string;
                  approvedAt: string;
                  snapshot?: {
                    requirements?: { id: string; title: string; classification: string }[];
                    deliverables?: { id: string; title: string }[];
                    openQuestions?: { id: string; question: string }[];
                  };
                }[]
              ).map((b) => (
                <li key={b.id} className="border-l-2 border-teal pl-4">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="font-display text-base font-semibold text-ink">
                      v{b.version}
                    </span>
                    <span className="mono text-[0.6875rem] text-ink-4">
                      {new Date(b.approvedAt).toISOString().slice(0, 16).replace("T", " ")}
                    </span>
                  </div>
                  <div className="mt-0.5 text-xs font-medium text-ink-2">{b.title}</div>
                  {b.note && (
                    <div className="mt-1 text-xs italic text-ink-4">“{b.note}”</div>
                  )}
                  <div className="mt-2 flex items-center gap-3">
                    <Badge tone="teal">Locked</Badge>
                    <button
                      type="button"
                      onClick={() =>
                        setInspectedVersion(inspectedVersion === b.version ? null : b.version)
                      }
                      className="text-xs font-semibold text-ink-3 underline underline-offset-4 hover:text-teal"
                    >
                      {inspectedVersion === b.version ? "Hide diff" : "Inspect diff"}
                    </button>
                  </div>
                  {inspectedVersion === b.version && b.snapshot && (
                    <div className="mt-3 space-y-2 rounded-xl border border-rule bg-bg p-3 text-xs text-ink-3">
                      <div className="mono text-[0.6875rem] text-ink-4">
                        {(b.snapshot.requirements ?? []).length} requirements ·{" "}
                        {(b.snapshot.deliverables ?? []).length} deliverables ·{" "}
                        {(b.snapshot.openQuestions ?? []).length} open questions
                      </div>
                      <DiffView
                        beforeLabel={`v${b.version} snapshot`}
                        afterLabel="Current live workspace"
                        before={[
                          ...(b.snapshot.requirements ?? []).map(
                            (r) => `[REQ:${r.classification}] ${r.title}`,
                          ),
                          ...(b.snapshot.deliverables ?? []).map((d) => `[DEL] ${d.title}`),
                        ].join("\n")}
                        after={[
                          ...requirements.map((r) => `[REQ:${r.classification}] ${r.title}`),
                          ...deliverables.map((d) => `[DEL] ${d.title}`),
                        ].join("\n")}
                      />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <DialogModal
        open={confirming}
        onOpenChange={setConfirming}
        title="Lock this version of the project?"
        description={`You are approving ${confirmed.length} confirmed requirements, ${deliverables.length} deliverables, ${criteria.length} acceptance criteria and ${openQuestions.length} still-open question${openQuestions.length === 1 ? "" : "s"} as the reference point for every future scope comparison.`}
      >
        <div className="space-y-4">
          {openQuestions.length > 0 && (
            <div className="rounded-xl border border-amber/40 bg-amber-soft px-4 py-3 text-sm text-amber">
              {openQuestions.length} clarification question
              {openQuestions.length === 1 ? " is" : "s are"} still open. They will
              be recorded as unresolved in the snapshot.
            </div>
          )}

          <Field label="Approval note (optional)" htmlFor="bl-note">
            <textarea
              id="bl-note"
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className={textareaClass}
              placeholder="Anything worth recording about this decision"
            />
          </Field>

          <label className="flex cursor-pointer items-start gap-3 text-sm text-ink-2">
            <input
              type="checkbox"
              checked={ack}
              onChange={(e) => setAck(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--teal)]"
            />
            I have reviewed the brief, the unresolved items and the original
            client request.
          </label>

          <div className="flex justify-end gap-2 border-t border-rule pt-4">
            <Button variant="ghost" onClick={() => setConfirming(false)}>
              Cancel
            </Button>
            <Button onClick={() => void approve()} disabled={!ack || busy}>
              {busy ? "Approving…" : "Approve and lock"}
            </Button>
          </div>
        </div>
      </DialogModal>
    </div>
  );
}
