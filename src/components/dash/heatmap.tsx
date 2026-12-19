import Link from "next/link";
import { rating } from "@/lib/riskmath";

const tone = { CRITICAL: "bg-bad/70 text-white", HIGH: "bg-warn/60", MEDIUM: "bg-info/30", LOW: "bg-ok/25" } as const;

/** 5×5 residual risk heatmap. Rows = likelihood (5 at top), columns = impact. Cells link to the filtered register. */
export function RiskHeatmap({ heat, base = "/governance/risk-register" }: { heat: number[][]; base?: string }) {
  return (
    <div className="flex gap-2">
      <div className="flex w-4 items-center justify-center"><span className="-rotate-90 whitespace-nowrap text-[10px] text-muted">Likelihood</span></div>
      <div className="flex-1">
        <div className="grid grid-cols-5 gap-[2px]">
          {[5, 4, 3, 2, 1].map((l) => [1, 2, 3, 4, 5].map((i) => {
            const n = heat[l - 1][i - 1];
            const band = rating(l * i);
            return (
              <Link key={`${l}${i}`} href={`${base}?l=${l}&i=${i}`} title={`Likelihood ${l} × Impact ${i} = ${l * i} (${band}): ${n} risks`}
                className={`flex aspect-[2/1] flex-col items-center justify-center rounded-sm text-[12px] font-semibold hover:ring-2 hover:ring-accent ${tone[band]} ${n === 0 ? "opacity-40" : ""}`}>
                <span className="tabular">{n}</span>
              </Link>
            );
          }))}
        </div>
        <div className="mt-1 grid grid-cols-5 text-center text-[10px] text-muted">{[1, 2, 3, 4, 5].map((i) => <span key={i}>{i}</span>)}</div>
        <div className="text-center text-[10px] text-muted">Impact · bands: ≥20 critical, ≥12 high, ≥6 medium</div>
      </div>
    </div>
  );
}
