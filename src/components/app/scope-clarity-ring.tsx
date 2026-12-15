import { Badge } from "@/components/ui";

export function ScopeClarityRing({
  confirmed,
  unclear,
  missing,
}: {
  confirmed: number;
  unclear: number;
  missing: number;
}) {
  const total = confirmed + unclear + missing;
  const clarityPct = total > 0 ? Math.round((confirmed / total) * 100) : 0;

  const r = 38;
  const c = 2 * Math.PI * r;

  const segConfirmed = total > 0 ? (confirmed / total) * c : 0;
  const segUnclear = total > 0 ? (unclear / total) * c : 0;
  const segMissing = total > 0 ? (missing / total) * c : 0;

  const readyToLock = total > 0 && missing === 0 && unclear === 0;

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
          {total > 0 && (
            <>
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
            </>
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
          <Badge tone={readyToLock ? "teal" : total === 0 ? "neutral" : "amber"}>
            {total === 0
              ? "No requirements"
              : readyToLock
                ? "Ready to lock"
                : "Needs clarification"}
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
