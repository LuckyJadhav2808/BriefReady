import { Sparkles } from "lucide-react";
import { Badge, Button } from "@/components/ui";

export function ScopeClarityRing({
  confirmed,
  unclear,
  missing,
  onAnalyze,
  analyzing = false,
  embedded = false,
}: {
  confirmed: number;
  unclear: number;
  missing: number;
  onAnalyze?: () => void;
  analyzing?: boolean;
  embedded?: boolean;
}) {
  const total = confirmed + unclear + missing;
  const clarityPct = total > 0 ? Math.round((confirmed / total) * 100) : 0;

  if (total === 0) {
    return (
      <div
        className={
          embedded
            ? "flex items-center gap-3.5"
            : "flex flex-col items-start gap-4 rounded-xl border border-dashed border-rule bg-bg/60 p-4 sm:flex-row sm:items-center sm:justify-between"
        }
      >
        <div className="flex items-center gap-3.5">
          <div className={`relative shrink-0 ${embedded ? "h-12 w-12" : "h-16 w-16"}`}>
            <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden>
              <circle
                cx="50"
                cy="50"
                r="38"
                fill="none"
                stroke="var(--rule-strong)"
                strokeWidth="8"
                strokeDasharray="10 8"
              />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="mono text-xs font-semibold text-ink-4">—</span>
            </div>
          </div>
          <div>
            <div className="text-xs font-semibold text-ink">
              No requirements extracted yet
            </div>
            <p className="mt-0.5 text-xs text-ink-3">
              Run AI extraction on the client request to score scope clarity and surface gaps.
            </p>
          </div>
        </div>
        {!embedded && onAnalyze && (
          <Button
            variant="outline"
            disabled={analyzing}
            onClick={onAnalyze}
            className="shrink-0"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {analyzing ? "Analyzing…" : "Run AI analysis"}
          </Button>
        )}
      </div>
    );
  }

  const r = 38;
  const c = 2 * Math.PI * r;

  const segConfirmed = (confirmed / total) * c;
  const segUnclear = (unclear / total) * c;
  const segMissing = (missing / total) * c;

  const readyToLock = missing === 0 && unclear === 0;

  if (embedded) {
    return (
      <div className="flex items-center gap-4 min-w-0">
        <div className="relative h-16 w-16 shrink-0">
          <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden>
            <circle
              cx="50"
              cy="50"
              r={r}
              fill="none"
              stroke="var(--surface-2)"
              strokeWidth="10"
            />
            {segConfirmed > 0 && (
              <circle
                cx="50"
                cy="50"
                r={r}
                fill="none"
                stroke="var(--teal)"
                strokeWidth="10"
                strokeDasharray={`${segConfirmed} ${c}`}
                strokeDashoffset={0}
              />
            )}
            {segUnclear > 0 && (
              <circle
                cx="50"
                cy="50"
                r={r}
                fill="none"
                stroke="var(--amber)"
                strokeWidth="10"
                strokeDasharray={`${segUnclear} ${c}`}
                strokeDashoffset={-segConfirmed}
              />
            )}
            {segMissing > 0 && (
              <circle
                cx="50"
                cy="50"
                r={r}
                fill="none"
                stroke="var(--coral)"
                strokeWidth="10"
                strokeDasharray={`${segMissing} ${c}`}
                strokeDashoffset={-(segConfirmed + segUnclear)}
              />
            )}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="font-display text-sm font-semibold leading-none text-ink">
              {clarityPct}%
            </span>
          </div>
        </div>

        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-ink">Scope Clarity</span>
            <Badge tone={readyToLock ? "teal" : "amber"}>
              {readyToLock ? "Ready to lock" : "Needs clarification"}
            </Badge>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-3">
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span className="h-2 w-2 rounded-full bg-teal" />
              <strong className="font-display font-semibold text-ink">{confirmed}</strong>
              Confirmed
            </span>
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span className="h-2 w-2 rounded-full bg-amber" />
              <strong className="font-display font-semibold text-ink">{unclear}</strong>
              Unclear
            </span>
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span className="h-2 w-2 rounded-full bg-coral" />
              <strong className="font-display font-semibold text-ink">{missing}</strong>
              Missing
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-rule/80 bg-bg/60 p-4 sm:flex-row sm:items-center sm:gap-5">
      <div className="relative h-24 w-24 shrink-0">
        <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden>
          <circle
            cx="50"
            cy="50"
            r={r}
            fill="none"
            stroke="var(--surface-2)"
            strokeWidth="10"
          />
          {segConfirmed > 0 && (
            <circle
              cx="50"
              cy="50"
              r={r}
              fill="none"
              stroke="var(--teal)"
              strokeWidth="10"
              strokeDasharray={`${segConfirmed} ${c}`}
              strokeDashoffset={0}
            />
          )}
          {segUnclear > 0 && (
            <circle
              cx="50"
              cy="50"
              r={r}
              fill="none"
              stroke="var(--amber)"
              strokeWidth="10"
              strokeDasharray={`${segUnclear} ${c}`}
              strokeDashoffset={-segConfirmed}
            />
          )}
          {segMissing > 0 && (
            <circle
              cx="50"
              cy="50"
              r={r}
              fill="none"
              stroke="var(--coral)"
              strokeWidth="10"
              strokeDasharray={`${segMissing} ${c}`}
              strokeDashoffset={-(segConfirmed + segUnclear)}
            />
          )}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-display text-lg font-semibold leading-none text-ink">
            {clarityPct}%
          </span>
          <span className="mt-0.5 text-[0.5625rem] font-semibold uppercase tracking-wider text-ink-4">
            clarity
          </span>
        </div>
      </div>

      <div className="w-full min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-ink">Scope Clarity</span>
          <Badge tone={readyToLock ? "teal" : "amber"}>
            {readyToLock ? "Ready to lock" : "Needs clarification"}
          </Badge>
        </div>

        <div className="grid grid-cols-3 gap-2 text-xs">
          <div className="rounded-lg border border-rule/70 bg-surface px-2.5 py-1.5">
            <div className="flex items-center gap-1.5 text-[0.6875rem] text-ink-3">
              <span className="h-2 w-2 rounded-full bg-teal" />
              Confirmed
            </div>
            <div className="mt-0.5 font-display text-sm font-semibold text-ink">
              {confirmed}
            </div>
          </div>
          <div className="rounded-lg border border-rule/70 bg-surface px-2.5 py-1.5">
            <div className="flex items-center gap-1.5 text-[0.6875rem] text-ink-3">
              <span className="h-2 w-2 rounded-full bg-amber" />
              Unclear
            </div>
            <div className="mt-0.5 font-display text-sm font-semibold text-ink">
              {unclear}
            </div>
          </div>
          <div className="rounded-lg border border-rule/70 bg-surface px-2.5 py-1.5">
            <div className="flex items-center gap-1.5 text-[0.6875rem] text-ink-3">
              <span className="h-2 w-2 rounded-full bg-coral" />
              Missing
            </div>
            <div className="mt-0.5 font-display text-sm font-semibold text-ink">
              {missing}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
