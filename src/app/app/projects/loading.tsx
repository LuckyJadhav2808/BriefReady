export default function ProjectsLoading() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-rule pb-5">
        <div className="space-y-2">
          <div className="h-3 w-32 rounded bg-surface-2" />
          <div className="h-9 w-48 rounded-lg bg-surface-2" />
        </div>
        <div className="h-10 w-36 rounded-full bg-surface-2" />
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-rule bg-surface p-3">
        <div className="h-9 flex-1 min-w-[200px] rounded-xl bg-surface-2" />
        <div className="h-9 w-48 rounded-xl bg-surface-2" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="h-52 rounded-2xl border border-rule bg-surface p-5"
          >
            <div className="h-5 w-24 rounded-full bg-surface-2" />
            <div className="mt-4 h-6 w-3/4 rounded bg-surface-2" />
            <div className="mt-2 h-3.5 w-1/2 rounded bg-surface-2" />
            <div className="mt-8 h-10 w-full rounded-xl bg-surface-2" />
          </div>
        ))}
      </div>
    </div>
  );
}
