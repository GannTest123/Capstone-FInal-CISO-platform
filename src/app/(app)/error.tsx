"use client";
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="rounded-md border border-bad/30 bg-bad/5 p-4">
      <h2 className="font-semibold">Something went wrong loading this page</h2>
      <p className="mt-1 text-[12px] text-muted">{error.message.startsWith("Not authorised") ? error.message : "The error was logged. Reference: " + (error.digest ?? "n/a")}</p>
      <button type="button" onClick={reset} className="mt-2 rounded border px-2 py-1 text-[12px]">Try again</button>
    </div>
  );
}
