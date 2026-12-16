export default function SettingsLoading() {
  return (
    <div className="mx-auto max-w-3xl space-y-6 animate-pulse">
      <div className="space-y-2">
        <div className="h-9 w-36 rounded-lg bg-surface-2" />
        <div className="h-4 w-72 rounded bg-surface-2" />
      </div>
      <div className="h-56 rounded-2xl border border-rule bg-surface p-6" />
      <div className="h-36 rounded-2xl border border-rule bg-surface p-6" />
    </div>
  );
}
