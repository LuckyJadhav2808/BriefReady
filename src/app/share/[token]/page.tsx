"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { CheckCircle2, ClipboardList, Send, ShieldCheck } from "lucide-react";
import { api, ClientApiError } from "@/lib/client";
import {
  Badge,
  Button,
  EmptyState,
  Spinner,
  inputClass,
  textareaClass,
  useToast,
} from "@/components/ui";
import { Mark } from "@/components/landing/marks";
import { ThemeToggle } from "@/components/theme-toggle";

interface SharedQuestion {
  id: string;
  question: string;
  explanation: string;
  priority: string;
  status: string;
  answer: string | null;
  answeredOrigin: string | null;
}

interface SharedChecklistItem {
  id: string;
  label: string;
  description: string;
  category: string;
  status: string;
  clientValue: string;
}

interface SharedPayload {
  project: {
    name: string;
    client: string;
    status: string;
  };
  questions: SharedQuestion[];
  checklistItems: SharedChecklistItem[];
  latestBaseline: {
    version: number;
    title: string;
    approvedAt: string;
  } | null;
  clientSignoff?: {
    version: number;
    signerName: string;
    tradeOffChoice: "standard" | "fast_track" | "phased";
    signedAt: string;
  } | null;
}

const PRIORITY_TONE = {
  critical: "coral",
  high: "amber",
  medium: "lavender",
  low: "neutral",
} as const;

export default function ClientSharePortalPage() {
  const { token } = useParams<{ token: string }>();
  const { node, ok, error: fail } = useToast();

  const [data, setData] = useState<SharedPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [checklistDrafts, setChecklistDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [tradeOffChoice, setTradeOffChoice] = useState<"standard" | "fast_track" | "phased">("standard");
  const [signerName, setSignerName] = useState("");

  const applyPayload = useCallback((res: SharedPayload) => {
    setData(res);
    setDrafts((prev) => {
      const next = { ...prev };
      for (const q of res.questions) {
        if (next[q.id] === undefined && q.answer) {
          next[q.id] = q.answer;
        }
      }
      return next;
    });
    setChecklistDrafts((prev) => {
      const next = { ...prev };
      for (const item of res.checklistItems ?? []) {
        if (next[item.id] === undefined && item.clientValue) {
          next[item.id] = item.clientValue;
        }
      }
      return next;
    });
    setLoadError(null);
  }, []);

  const load = useCallback(async () => {
    try {
      const res = await api<SharedPayload>(`/api/share/${encodeURIComponent(token)}`);
      applyPayload(res);
    } catch (e) {
      setLoadError(
        e instanceof ClientApiError
          ? e.message
          : "This clarification link is invalid or no longer active.",
      );
    } finally {
      setLoading(false);
    }
  }, [token, applyPayload]);

  useEffect(() => {
    let active = true;
    api<SharedPayload>(`/api/share/${encodeURIComponent(token)}`)
      .then((res) => {
        if (active) applyPayload(res);
      })
      .catch((e) => {
        if (active) {
          setLoadError(
            e instanceof ClientApiError
              ? e.message
              : "This clarification link is invalid or no longer active.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, applyPayload]);

  const submitAll = async () => {
    if (!data) return;
    const answers = data.questions
      .map((q) => ({
        questionId: q.id,
        answer: (drafts[q.id] ?? "").trim(),
      }))
      .filter((a) => a.answer.length > 0);

    const checklistUpdates = (data.checklistItems ?? [])
      .map((item) => ({
        itemId: item.id,
        clientValue: (checklistDrafts[item.id] ?? "").trim(),
      }))
      .filter((c) => c.clientValue.length > 0);

    const hasSignoff = Boolean(data.latestBaseline && signerName.trim().length >= 2);

    if (!answers.length && !checklistUpdates.length && !hasSignoff) {
      fail("Please enter at least one answer, checklist item, or your sign-off name.");
      return;
    }

    setBusy(true);
    try {
      const res = await api<{ updatedCount: number; checklistUpdatedCount: number; signedOff?: boolean }>(
        `/api/share/${encodeURIComponent(token)}`,
        {
          method: "POST",
          json: {
            answers,
            checklistUpdates,
            ...(hasSignoff && data.latestBaseline
              ? {
                  baselineSignoff: {
                    version: data.latestBaseline.version,
                    signerName: signerName.trim(),
                    tradeOffChoice,
                  },
                }
              : {}),
          },
        },
      );
      setSubmitted(true);
      await load();
      const total = res.updatedCount + res.checklistUpdatedCount;
      ok(`Recorded ${total} update${total === 1 ? "" : "s"}.`);
    } catch (e) {
      fail(e instanceof ClientApiError ? e.message : "Could not submit responses.");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg text-ink-3">
        <div className="flex items-center gap-3">
          <Spinner /> Loading clarification questions…
        </div>
      </div>
    );
  }

  if (loadError || !data) {
    return (
      <div className="flex min-h-screen flex-col bg-bg text-ink">
        <header className="flex items-center justify-between border-b border-rule bg-surface px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <Mark className="h-5 w-5 text-teal" />
            <span className="font-display text-lg font-semibold tracking-tight">
              Brief<span className="text-teal">Ready</span>
            </span>
          </div>
          <ThemeToggle />
        </header>
        <main className="mx-auto flex w-full max-w-2xl flex-1 items-center px-4 py-12">
          <EmptyState
            title="Link unavailable"
            body={loadError ?? "This clarification link is disabled or expired."}
            code="404"
          />
        </main>
      </div>
    );
  }

  const answeredCount = data.questions.filter((q) => q.status === "answered").length;
  const totalCount = data.questions.length;

  return (
    <div className="flex min-h-screen flex-col bg-bg text-ink">
      {node}
      <header className="sticky top-0 z-20 border-b border-rule bg-surface/95 px-4 py-3 backdrop-blur-sm sm:px-6">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Mark className="h-5 w-5 text-teal" />
            <span className="font-display text-base font-semibold tracking-tight sm:text-lg">
              Brief<span className="text-teal">Ready</span>
            </span>
            <span className="hidden text-xs text-ink-4 sm:inline">
              · Client Clarification Portal
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            {data.latestBaseline && (
              <Badge tone="teal">Baseline v{data.latestBaseline.version}</Badge>
            )}
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-4 py-6 sm:px-6 sm:py-10">
        {/* Project Intro Card */}
        <section className="rounded-2xl border border-rule bg-surface p-5 shadow-[var(--shadow-sm)] sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="label text-ink-4">
              {data.project.client ? `Prepared for ${data.project.client}` : "Client Review"}
            </span>
            <span className="mono rounded-full bg-surface-2 px-2.5 py-0.5 text-xs font-semibold text-ink-2">
              {answeredCount} of {totalCount} answered
            </span>
          </div>
          <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            {data.project.name}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-3">
            Please review and answer the questions below so both teams share the exact
            same understanding before work proceeds. Your responses are saved directly
            to the project record.
          </p>
        </section>

        {submitted && (
          <div className="flex items-start gap-3 rounded-2xl border border-teal/35 bg-teal-soft/60 p-4 text-sm text-ink">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-teal" />
            <div>
              <div className="font-semibold text-teal">Responses saved</div>
              <p className="mt-0.5 text-xs text-ink-2">
                Thank you! Your answers have been recorded as client-confirmed. You can
                update any response below anytime while this link is active.
              </p>
            </div>
          </div>
        )}

        {data.questions.length === 0 ? (
          <EmptyState
            title="All caught up"
            body="There are no open clarification questions for this project right now."
            code="00"
          />
        ) : (
          <ol className="space-y-4">
            {data.questions.map((q, i) => (
              <li
                key={q.id}
                className={`rounded-2xl border bg-surface p-5 shadow-[var(--shadow-sm)] ${
                  q.status === "answered" ? "border-teal/35" : "border-rule"
                }`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-surface-2 font-mono text-xs font-semibold text-ink-3">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <Badge
                    tone={PRIORITY_TONE[q.priority as keyof typeof PRIORITY_TONE] ?? "neutral"}
                  >
                    {q.priority}
                  </Badge>
                  {q.status === "answered" && (
                    <Badge tone="teal">Answered</Badge>
                  )}
                </div>

                <h2 className="mt-3 font-display text-lg font-medium leading-snug text-ink">
                  {q.question}
                </h2>
                {q.explanation && (
                  <p className="mt-1.5 text-xs leading-relaxed text-ink-3">
                    <span className="font-semibold text-ink-2">Why this matters: </span>
                    {q.explanation}
                  </p>
                )}

                <div className="mt-3.5">
                  <textarea
                    rows={2}
                    maxLength={4000}
                    value={drafts[q.id] ?? ""}
                    onChange={(e) =>
                      setDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))
                    }
                    placeholder="Type your decision or answer here…"
                    className={`${textareaClass} bg-bg text-sm`}
                  />
                </div>
              </li>
            ))}
          </ol>
        )}

        {(data.checklistItems?.length ?? 0) > 0 && (
          <section className="space-y-3 rounded-2xl border border-rule bg-surface p-5 shadow-[var(--shadow-sm)] sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule pb-3">
              <div className="flex items-center gap-2">
                <ClipboardList className="h-4 w-4 text-amber" />
                <h2 className="font-display text-lg font-semibold text-ink">
                  Needed from you before kickoff
                </h2>
              </div>
              <span className="mono text-xs text-ink-3">
                {data.checklistItems.filter((c) => c.status !== "pending").length} of{" "}
                {data.checklistItems.length} provided
              </span>
            </div>
            <ul className="space-y-3">
              {data.checklistItems.map((item) => (
                <li
                  key={item.id}
                  className={`rounded-xl border p-4 ${
                    item.status !== "pending"
                      ? "border-teal/35 bg-teal-soft/20"
                      : "border-rule bg-bg"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-ink">{item.label}</span>
                    <div className="flex items-center gap-1.5">
                      <Badge tone="neutral">{item.category}</Badge>
                      <Badge tone={item.status !== "pending" ? "teal" : "amber"}>
                        {item.status === "verified"
                          ? "Verified"
                          : item.status === "submitted"
                            ? "Submitted"
                            : "Needed"}
                      </Badge>
                    </div>
                  </div>
                  {item.description && (
                    <p className="mt-1 text-xs text-ink-3">{item.description}</p>
                  )}
                  <input
                    type="text"
                    maxLength={1000}
                    value={checklistDrafts[item.id] ?? ""}
                    onChange={(e) =>
                      setChecklistDrafts((prev) => ({
                        ...prev,
                        [item.id]: e.target.value,
                      }))
                    }
                    placeholder="Paste Drive/Figma link, credentials note, or status…"
                    className={`${inputClass} mt-2.5 bg-surface text-sm`}
                  />
                </li>
              ))}
            </ul>
          </section>
        )}

        {data.latestBaseline && (
          <section className="space-y-4 rounded-2xl border border-rule bg-surface p-5 shadow-[var(--shadow-sm)] sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule pb-3">
              <div>
                <h2 className="font-display text-lg font-semibold text-ink">
                  Delivery Trade-Off &amp; Baseline v{data.latestBaseline.version} Sign-Off
                </h2>
                <p className="mt-0.5 text-xs text-ink-3">
                  Choose your preferred delivery pace and sign off to lock {data.latestBaseline.title}.
                </p>
              </div>
              {data.clientSignoff && (
                <Badge tone="teal">Signed by {data.clientSignoff.signerName}</Badge>
              )}
            </div>

            <div className="grid gap-2.5 sm:grid-cols-3">
              {(
                [
                  {
                    id: "standard" as const,
                    title: "Standard Scope",
                    desc: "Full agreed scope on standard timeline.",
                  },
                  {
                    id: "fast_track" as const,
                    title: "Fast-Track MVP",
                    desc: "Core launch features first, extras in v2.",
                  },
                  {
                    id: "phased" as const,
                    title: "Phased Rollout",
                    desc: "Milestone-by-milestone delivery & sign-off.",
                  },
                ] as const
              ).map((opt) => {
                const active = tradeOffChoice === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTradeOffChoice(opt.id)}
                    className={`rounded-xl border p-3 text-left transition-all ${
                      active
                        ? "border-teal bg-teal-soft/40 ring-1 ring-teal"
                        : "border-rule bg-bg hover:border-ink-4"
                    }`}
                  >
                    <div className="text-xs font-semibold text-ink">{opt.title}</div>
                    <div className="mt-1 text-[0.6875rem] leading-snug text-ink-3">
                      {opt.desc}
                    </div>
                  </button>
                );
              })}
            </div>

            <div>
              <label htmlFor="signer-name" className="block text-xs font-medium text-ink-2">
                Your full name (optional sign-off)
              </label>
              <input
                id="signer-name"
                type="text"
                maxLength={120}
                value={signerName}
                onChange={(e) => setSignerName(e.target.value)}
                placeholder="Type your name to confirm Baseline sign-off…"
                className={`${inputClass} mt-1.5 bg-bg text-sm`}
              />
            </div>
          </section>
        )}

        {(data.questions.length > 0 || (data.checklistItems?.length ?? 0) > 0 || Boolean(data.latestBaseline)) && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rule bg-surface p-4 shadow-[var(--shadow-sm)]">
            <span className="flex items-center gap-2 text-xs text-ink-3">
              <ShieldCheck className="h-4 w-4 text-teal" />
              Responses are timestamped and attributed as client-confirmed.
            </span>
            <Button disabled={busy} onClick={() => void submitAll()} className="w-full sm:w-auto">
              <Send className="h-3.5 w-3.5" />
              {busy ? "Submitting…" : "Submit responses"}
            </Button>
          </div>
        )}
      </main>
    </div>
  );
}
