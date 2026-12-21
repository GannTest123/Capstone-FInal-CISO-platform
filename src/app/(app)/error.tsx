"use client";
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="glass rounded-[20px] border-bad/30 p-6">
      <h2 className="font-semibold">Something went wrong loading this page</h2>
      <p className="mt-1 text-[13px] text-muted">{error.message.startsWith("Not authorised") ? error.message : "The error was logged. Reference: " + (error.digest ?? "n/a")}</p>
      <button type="button" onClick={reset} className="mt-3 rounded-[12px] bg-brand px-3 py-1.5 text-[13px] font-semibold text-white">Try again</button>
    </div>
  );
}
