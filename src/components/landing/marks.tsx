/**
 * BriefReady identity mark.
 * A source rule on the left, a requirement rule on the right, and the
 * evidence link between them — the product in one glyph.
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
        d="M8 6v36"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="square"
      />
      <path
        d="M40 6v36"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="square"
      />
      <path
        d="M8 17h13.5c3.6 0 5.4 2.2 5.4 5.4S25.4 28 21.8 28H14"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="square"
      />
      <path
        d="M27 31h13"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="square"
        opacity="0.45"
      />
      <circle cx="34" cy="17" r="3.6" fill="currentColor" />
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
