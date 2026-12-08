"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useReactToPrint } from "react-to-print";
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
import { DiffView } from "@/components/ui/diff-view";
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
    <div ref={printRef}>
      {node}

      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-rule pb-5">
        <div>
          <div className="label text-ink-4">Approved baseline &amp; version history</div>
          <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink">
            {latest ? `Baseline v${latest.version} approved` : "Nothing approved yet"}
          </h1>
          <p className="mt-1 text-sm text-ink-3">
            Lock an immutable snapshot of your brief and deliverables to unlock Scope Check and inspect version diffs below.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => handlePrint()} className="no-print">
            Print / PDF
          </Button>
          <Badge tone={latest ? "teal" : "amber"}>
            {latest ? "Immutable" : "Approval pending"}
          </Badge>
        </div>
      </div>

      <div className="mt-8 space-y-8">
        {/* 1. Primary: pre-approval review & approve action */}
        <section className="rounded-2xl border border-rule bg-surface p-6">
          <h2 className="border-b border-rule pb-3 font-display text-xl text-ink">
            Pre-approval review
          </h2>

          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            {[
              ["Confirmed", confirmed.length, "border-teal/30 bg-teal-soft text-teal"],
              ["Unclear", unclear.length, "border-amber/30 bg-amber-soft text-amber"],
              ["Missing", missing.length, "border-coral/30 bg-coral-soft text-coral"],
            ].map(([l, v, cls]) => (
              <div key={l as string} className={`rounded-2xl border px-5 py-4 ${cls}`}>
                <div className="font-display text-3xl font-semibold leading-none">
                  {v as number}
                </div>
                <div className="label mt-2 text-ink-2">{l as string}</div>
              </div>
            ))}
          </div>

          <ReviewBlock
            title="Project brief"
            count={(brief?.sections as unknown[])?.length ?? 0}
            unit="sections"
            href={`/app/projects/${id}/brief`}
          />
          <ReviewBlock
            title="Confirmed requirements"
            count={confirmed.length}
            unit="items"
            href={`/app/projects/${id}/evidence`}
          />
          <ReviewBlock
            title="Unclear requirements"
            count={unclear.length}
            unit="items"
            href={`/app/projects/${id}/evidence`}
            tone="amber"
          />
          <ReviewBlock
            title="Missing information"
            count={missing.length}
            unit="items"
            href={`/app/projects/${id}/evidence`}
            tone="coral"
          />
          <ReviewBlock
            title="Deliverables"
            count={deliverables.length}
            unit={`· ${criteria.length} acceptance criteria`}
            href={`/app/projects/${id}/deliverables`}
          />
          <ReviewBlock
            title="Open clarification questions"
            count={openQuestions.length}
            unit="open"
            href={`/app/projects/${id}/questions`}
            tone={openQuestions.length ? "lavender" : "teal"}
          />

          <div className="mt-6 border border-rule bg-surface p-5">
            <div className="label text-ink-4">Original client request</div>
            {source ? (
              <p className="mt-3 max-h-40 overflow-y-auto whitespace-pre-wrap font-mono text-xs leading-relaxed text-ink-3">
                {source.content}
              </p>
            ) : (
              <p className="mt-3 text-sm text-coral">
                No source request on file — approval is blocked.
              </p>
            )}
            <p className="mt-3 text-[0.6875rem] text-ink-4">
              This text is copied into every baseline snapshot and is never
              modified.
            </p>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <Button onClick={() => setConfirming(true)} disabled={!brief || !source}>
              Approve and lock baseline
            </Button>
            <Link href={`/app/projects/${id}/brief`}>
              <Button variant="outline">Edit the brief first</Button>
            </Link>
          </div>
          {!brief && (
            <p className="mt-3 text-sm text-coral">
              There is no brief to approve yet. Run the analysis first.
            </p>
          )}
        </section>

        {/* 2. Secondary: version history & snapshot diffs */}
        <section className="rounded-2xl border border-rule bg-surface p-6">
          <h2 className="border-b border-rule pb-3 font-display text-xl text-ink">
            Version history
          </h2>
          {baselines.length === 0 ? (
            <p className="mt-4 text-sm leading-relaxed text-ink-3">
              Once approved, each baseline is written as an immutable snapshot —
              brief, requirements, deliverables, criteria, open questions and the
              original request. Later changes create a new revision instead of
              editing this one.
            </p>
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
                    <span className="font-display text-lg text-ink">v{b.version}</span>
                    <span className="mono text-[0.625rem] text-ink-4">
                      {new Date(b.approvedAt).toISOString().slice(0, 16).replace("T", " ")}
                    </span>
                  </div>
                  <div className="mt-1 text-sm text-ink-3">{b.title}</div>
                  {b.note && (
                    <div className="mt-1 text-xs italic text-ink-4">“{b.note}”</div>
                  )}
                  <div className="mt-2 flex items-center gap-3">
                    <span className="label text-teal">Locked</span>
                    <button
                      type="button"
                      onClick={() =>
                        setInspectedVersion(inspectedVersion === b.version ? null : b.version)
                      }
                      className="text-[0.625rem] font-bold uppercase tracking-[0.12em] text-ink-3 underline underline-offset-4 hover:text-teal"
                    >
                      {inspectedVersion === b.version ? "Hide snapshot" : "Inspect"}
                    </button>
                  </div>
                  {inspectedVersion === b.version && b.snapshot && (
                    <div className="mt-3 space-y-2 border border-rule bg-surface p-3 text-xs text-ink-3">
                      <div className="mono text-[0.625rem] text-ink-4">
                        {(b.snapshot.requirements ?? []).length} requirements ·{" "}
                        {(b.snapshot.deliverables ?? []).length} deliverables ·{" "}
                        {(b.snapshot.openQuestions ?? []).length} open questions
                      </div>
                      {(b.snapshot.requirements ?? []).slice(0, 5).map((r) => (
                        <div key={r.id} className="truncate">
                          <span className="mono text-[0.625rem] uppercase text-ink-4">
                            [{r.classification}]{" "}
                          </span>
                          {r.title}
                        </div>
                      ))}
                      {(b.snapshot.requirements ?? []).length > 5 && (
                        <div className="text-[0.6875rem] text-ink-4">
                          + {(b.snapshot.requirements ?? []).length - 5} more requirements
                        </div>
                      )}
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

          <div className="mt-8 border-t border-rule pt-5">
            <div className="label text-ink-4">What approval does</div>
            <ul className="mt-3 grid gap-2 text-[0.8125rem] leading-relaxed text-ink-3 sm:grid-cols-2">
              <li>• Freezes the brief, requirements and deliverables.</li>
              <li>• Unlocks ScopeGuard for this project.</li>
              <li>• Records your account and the timestamp.</li>
              <li>• Cannot be edited afterwards — only superseded.</li>
            </ul>
          </div>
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

function ReviewBlock({
  title,
  count,
  unit,
  href,
  tone = "ink",
}: {
  title: string;
  count: number;
  unit: string;
  href: string;
  tone?: "ink" | "amber" | "coral" | "lavender" | "teal";
}) {
  const tones = {
    ink: "text-ink",
    amber: "text-amber",
    coral: "text-coral",
    lavender: "text-lavender",
    teal: "text-teal",
  } as const;
  return (
    <Link
      href={href}
      className="group mt-px flex items-center justify-between gap-4 border border-rule bg-bg px-4 py-3.5 transition-colors hover:bg-surface-2"
    >
      <span className="text-sm text-ink-2 group-hover:text-ink">{title}</span>
      <span className="flex items-baseline gap-2">
        <span className={`font-display text-xl ${tones[tone]}`}>{count}</span>
        <span className="mono text-[0.625rem] uppercase text-ink-4">{unit}</span>
      </span>
    </Link>
  );
}
