import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { cn } from "@/lib/utils";

export interface KpiView { key: string; label: string; display: string; value: number; unit: string; previous: number | null; targetDisplay: string; target: number; betterWhen: "higher" | "lower"; source: string; href: string; freshness: string; snapshotAsOf: string | null }

export function KpiTile({ k }: { k: KpiView }) {
  const delta = k.previous === null ? null : k.value - k.previous;
  const better = delta === null || Math.abs(delta) < 0.05 ? null : (delta > 0) === (k.betterWhen === "higher");
  const onTarget = k.betterWhen === "higher" ? k.value >= k.target : k.value <= k.target;
  const fmt = (n: number) => (Number.isInteger(n) ? n.toString() : n.toFixed(1));
  return (
    <Link href={k.href} className="group block rounded-md border bg-panel px-3 py-2 transition-colors hover:border-accent/60" title={`Source: ${k.source}. Click to drill down.`}>
      <div className="flex items-center justify-between gap-1">
        <span className="truncate text-[11px] text-muted">{k.label}</span>
        <span className={cn("rounded px-1 text-[9.5px] font-semibold uppercase", onTarget ? "bg-ok/15 text-ok" : "bg-warn/15 text-warn")}>{onTarget ? "on target" : "off target"}</span>
      </div>
      <div className="tabular mt-0.5 text-[19px] font-semibold leading-tight">{k.display}</div>
      <div className="flex items-center gap-1 text-[11px]">
        {delta === null ? <span className="text-muted">no previous period</span> : (
          <>
            {Math.abs(delta) < 0.05 ? <Minus className="h-3 w-3 text-muted" /> : delta > 0 ? <ArrowUpRight className={cn("h-3 w-3", better ? "text-ok" : "text-bad")} /> : <ArrowDownRight className={cn("h-3 w-3", better ? "text-ok" : "text-bad")} />}
            <span className="tabular text-muted">prev {fmt(k.previous!)}</span>
          </>
        )}
        <span className="ml-auto text-muted">target {k.targetDisplay}</span>
      </div>
      <div className="mt-1 truncate border-t pt-1 text-[10px] text-muted">{k.source} · live {k.freshness.slice(11, 16)} UTC</div>
    </Link>
  );
}
