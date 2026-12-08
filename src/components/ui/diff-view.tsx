"use client";

import { useMemo } from "react";
import { diffLines } from "diff";

export function DiffView({
  before,
  after,
  beforeLabel = "Previous",
  afterLabel = "Current",
}: {
  before: string;
  after: string;
  beforeLabel?: string;
  afterLabel?: string;
}) {
  const parts = useMemo(() => diffLines(before, after), [before, after]);
  const hasChanges = parts.some((p) => p.added || p.removed);

  return (
    <div className="overflow-hidden rounded-xl border border-rule bg-surface">
      <div className="flex items-center justify-between border-b border-rule bg-surface-2 px-3.5 py-2 text-[0.6875rem] font-semibold uppercase tracking-[0.12em] text-ink-4">
        <span>
          {beforeLabel} → {afterLabel}
        </span>
        <span className="mono">{hasChanges ? "Changed" : "Identical"}</span>
      </div>
      <div className="max-h-72 overflow-y-auto p-3 font-mono text-xs leading-relaxed">
        {!hasChanges ? (
          <p className="text-ink-4">No textual differences between these snapshots.</p>
        ) : (
          parts.map((part, idx) => {
            const lines = part.value.split("\n");
            if (lines[lines.length - 1] === "") lines.pop();
            return lines.map((line, lIdx) => (
              <div
                key={`${idx}-${lIdx}`}
                className={`whitespace-pre-wrap px-2 py-0.5 ${
                  part.added
                    ? "bg-teal-soft/60 text-teal"
                    : part.removed
                      ? "bg-coral-soft/60 text-coral line-through decoration-coral/50"
                      : "text-ink-3"
                }`}
              >
                <span className="mr-2 inline-block w-3 select-none opacity-70">
                  {part.added ? "+" : part.removed ? "-" : " "}
                </span>
                {line || " "}
              </div>
            ));
          })
        )}
      </div>
    </div>
  );
}
