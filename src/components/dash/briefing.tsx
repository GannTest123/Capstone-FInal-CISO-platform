import Link from "next/link";
import { Sparkles } from "lucide-react";
import type { Briefing } from "@/server/dashboard";

export function BriefingPanel({ b, aiHref }: { b: Briefing; aiHref?: string }) {
  return (
    <section id="briefing" className="glass animate-rise rounded-[20px]">
      <header className="flex flex-wrap items-center justify-between gap-2 px-5 pt-4">
        <div className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-ai" /><h2 className="text-[16px] font-bold">Full executive briefing</h2>
          <span className="text-[13px] text-muted">{b.method}</span></div>
        {aiHref && <Link href={aiHref} className="rounded-[12px] border border-ai/40 px-3 py-1 text-[13px] font-semibold text-ai hover:bg-ai/10">Ask the AI Deputy CISO for a briefing</Link>}
      </header>
      <div className="grid gap-4 p-5 md:grid-cols-2 xl:grid-cols-3">
        {b.sections.map((s) => (
          <div key={s.key}>
            <h3 className="mb-1 text-[12px] font-semibold uppercase tracking-wide text-muted">{s.title}</h3>
            {s.items.length === 0 ? <p className="text-[13px] text-muted">Nothing in the records for this period.</p> : (
              <ul className="space-y-1">
                {s.items.slice(0, 6).map((it, i) => (
                  <li key={i} className="text-[13px] leading-snug">
                    {it.text}{" "}
                    {it.refs.map((r) => <Link key={r.label + r.href} href={r.href} className="mr-1 inline-block rounded-md bg-panel-2 px-1 font-mono text-[11.5px] text-accent hover:underline">{r.label}</Link>)}
                  </li>
                ))}
                {s.items.length > 6 && <li className="text-[12px] text-muted">+{s.items.length - 6} more</li>}
              </ul>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
