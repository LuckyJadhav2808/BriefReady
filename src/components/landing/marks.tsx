/**
 * BriefReady identity mark.
 * A precision folded brief document locked with a teal verification check —
 * reads crisply from 16px favicon up to hero scale.
 */
export function Mark({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      className={className}
      role="img"
      aria-label="BriefReady"
      fill="none"
    >
      <path
        d="M14 7h15l10 10v22a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4V11a4 4 0 0 1 4-4Z"
        stroke="currentColor"
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      <path
        d="M29 7v8a2 2 0 0 0 2 2h8"
        stroke="currentColor"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M16 17h7"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        opacity="0.45"
      />
      <path
        d="M16.5 29 21.5 34 32 23"
        stroke="var(--teal, #0d9488)"
        strokeWidth="3.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Small ledger tick used as a section ornament. */
export function Tick({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} aria-hidden fill="none">
      <path
        d="M2 8.5 6 12.5 14 3.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="square"
      />
    </svg>
  );
}

/** Hairline arrow used between pipeline stages. */
export function Arrow({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 12" className={className} aria-hidden fill="none">
      <path
        d="M0 6h34m0 0-6-5m6 5-6 5"
        stroke="currentColor"
        strokeWidth="1.5"
      />
    </svg>
  );
}
