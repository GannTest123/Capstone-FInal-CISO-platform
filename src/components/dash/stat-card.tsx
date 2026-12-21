import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { Icon } from "@/components/shell/icons";
import { ScoreInfo, type ScoreDocView } from "./score-info";
import { cn } from "@/lib/utils";

export interface StatCardView { key: string; label: string; display: string; unit: string; value: number; previous: number | null; betterWhen: "higher" | "lower"; href: string; icon: string; doc: ScoreDocView }

/** Executive KPI card (Vision UI mini statistics card): value, change vs previous period, icon, drill-down and calculation popover. */
export function StatCard({ k }: { k: StatCardView }) {
  const delta = k.previous === null ? null : k.value - k.previous;
  const flat = delta === null || Math.abs(delta) < 0.05;
  const better = flat ? null : (delta! > 0) === (k.betterWhen === "higher");
  const pct = delta === null || !k.previous ? null : (delta / Math.abs(k.previous)) * 100;
  return (
    <div className="glass lift animate-rise relative rounded-[20px] p-5 has-[[aria-expanded=true]]:z-30">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
            <span className="text-[13px] font-medium leading-tight text-muted">{k.label}</span>
            <ScoreInfo doc={k.doc} label={k.label} />
          </div>
          <Link href={k.href} className="group mt-1 flex items-baseline gap-2" title="Open the underlying records">
            <span className="tabular text-[28px] font-bold leading-none group-hover:underline">{k.display}</span>
            <span className="truncate text-[13px] text-muted">{k.unit}</span>
          </Link>
          <div className="mt-2 flex items-center gap-1 text-[13px]">
            {delta === null ? <span className="text-muted">No previous period</span> : (
              <>
                {flat ? <Minus className="h-3.5 w-3.5 text-muted" /> : delta! > 0 ? <ArrowUpRight className={cn("h-3.5 w-3.5", better ? "text-ok" : "text-bad")} /> : <ArrowDownRight className={cn("h-3.5 w-3.5", better ? "text-ok" : "text-bad")} />}
                <span className={cn("tabular font-bold", flat ? "text-muted" : better ? "text-ok" : "text-bad")}>
                  {flat ? "no change" : pct === null ? `${delta! > 0 ? "+" : ""}${delta!.toFixed(1)}` : `${pct > 0 ? "+" : ""}${pct.toFixed(1)}%`}
                </span>
                <span className="text-muted">vs previous ({Number.isInteger(k.previous!) ? k.previous : k.previous!.toFixed(1)})</span>
              </>
            )}
          </div>
        </div>
        <span className="icon-box h-[45px] w-[45px] shrink-0"><Icon name={k.icon} className="h-5 w-5" /></span>
      </div>
    </div>
  );
}
