export default function AppLoading() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-8 w-64 rounded-xl bg-surface-2" />
          <div className="h-4 w-96 max-w-full rounded-lg bg-surface-2/80" />
        </div>
        <div className="h-9 w-56 rounded-full bg-surface-2" />
      </div>
      <div className="h-12 w-full rounded-2xl border border-rule bg-surface" />
      <div className="grid gap-4 md:grid-cols-3">
        <div className="h-32 rounded-2xl border border-rule bg-surface" />
        <div className="h-32 rounded-2xl border border-rule bg-surface" />
        <div className="h-32 rounded-2xl border border-rule bg-surface" />
      </div>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <div className="h-52 rounded-2xl border border-rule bg-surface" />
        <div className="h-52 rounded-2xl border border-rule bg-surface" />
        <div className="h-52 rounded-2xl border border-rule bg-surface" />
      </div>
    </div>
  );
}
