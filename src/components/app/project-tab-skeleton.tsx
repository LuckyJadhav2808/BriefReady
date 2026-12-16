export function ProjectTabSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-rule bg-surface p-5">
        <div className="space-y-2">
          <div className="h-6 w-48 rounded-lg bg-surface-2" />
          <div className="h-4 w-72 rounded bg-surface-2" />
        </div>
        <div className="flex gap-2">
          <div className="h-9 w-28 rounded-xl bg-surface-2" />
          <div className="h-9 w-28 rounded-xl bg-surface-2" />
        </div>
      </div>
      <div className="h-72 rounded-2xl border border-rule bg-surface p-6" />
    </div>
  );
}
