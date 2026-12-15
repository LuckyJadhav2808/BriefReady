export default function ProjectLoading() {
  return (
    <div className="space-y-5 animate-pulse">
      <div className="h-28 w-full rounded-2xl border border-rule bg-surface" />
      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <div className="h-80 rounded-2xl border border-rule bg-surface" />
        <div className="h-80 rounded-2xl border border-rule bg-surface" />
      </div>
    </div>
  );
}
