export default function Loading() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading">
      <div className="h-6 w-64 animate-pulse rounded bg-panel-2" />
      <div className="grid grid-cols-2 gap-2 md:grid-cols-5">{Array.from({ length: 10 }).map((_, i) => <div key={i} className="h-20 animate-pulse rounded-md bg-panel-2" />)}</div>
      <div className="h-64 animate-pulse rounded-md bg-panel-2" />
    </div>
  );
}
