export default function Loading() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading">
      <div className="skeleton h-8 w-72" />
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton h-[120px] !rounded-[20px]" />)}</div>
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="skeleton h-72 !rounded-[20px] xl:col-span-6" /><div className="skeleton h-72 !rounded-[20px] xl:col-span-3" /><div className="skeleton h-72 !rounded-[20px] xl:col-span-3" />
      </div>
    </div>
  );
}
