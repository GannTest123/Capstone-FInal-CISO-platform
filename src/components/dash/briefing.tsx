import Link from "next/link";
import { Sparkles } from "lucide-react";
import type { Briefing } from "@/server/dashboard";

export function BriefingPanel({ b, aiHref }: { b: Briefing; aiHref?: string }) {
  return (
    <section className="rounded-md border border-ai/30 bg-panel">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-ai/20 px-3 py-2">
        <div className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-ai" /><h2 className="text-[13px] font-semibold">Executive briefing</h2>
          <span className="text-[11px] text-muted">{b.method}</span></div>
        {aiHref && <Link href={aiHref} className="rounded border border-ai/40 px-2 py-0.5 text-[11.5px] text-ai hover:bg-ai/10">Ask the AI Deputy CISO for a briefing</Link>}
      </header>
      <div className="grid gap-3 p-3 md:grid-cols-2 xl:grid-cols-3">
        {b.sections.map((s) => (
          <div key={s.key}>
            <h3 className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted">{s.title}</h3>
            {s.items.length === 0 ? <p className="text-[12px] text-muted">Nothing in the records for this period.</p> : (
              <ul className="space-y-1">
                {s.items.slice(0, 6).map((it, i) => (
                  <li key={i} className="text-[12px] leading-snug">
                    {it.text}{" "}
                    {it.refs.map((r) => <Link key={r.label + r.href} href={r.href} className="mr-1 inline-block rounded bg-panel-2 px-1 font-mono text-[10.5px] text-accent hover:underline">{r.label}</Link>)}
                  </li>
                ))}
                {s.items.length > 6 && <li className="text-[11px] text-muted">+{s.items.length - 6} more</li>}
              </ul>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
