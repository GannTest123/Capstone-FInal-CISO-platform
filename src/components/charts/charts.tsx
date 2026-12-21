"use client";
// Chart wrappers on Recharts. Categorical colours follow the validated fixed
// order (--s1..--s8); status colours (--ok/--warn/--bad) are only used for state
// and always come with a text label. Every chart offers a table view, and marks
// with an `href` drill down on click.
import { useId, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, LineChart, Line, Legend, AreaChart, Area,
  RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis, PieChart, Pie, Cell,
} from "recharts";
import { Table2, BarChart3 } from "lucide-react";

export const SERIES = ["var(--s1)", "var(--s2)", "var(--s3)", "var(--s4)", "var(--s5)", "var(--s6)", "var(--s7)", "var(--s8)"];
export const STATUS: Record<string, string> = { ok: "var(--ok)", warn: "var(--warn)", bad: "var(--bad)", info: "var(--info)", gray: "var(--gray)", ai: "var(--ai)", CRITICAL: "var(--sev-critical)", HIGH: "var(--sev-high)", MEDIUM: "var(--sev-medium)", LOW: "var(--sev-low)" };

export type Datum = Record<string, string | number | null> & { href?: string | null };
export interface Series { key: string; label: string; color?: string; stack?: string }

const legendText = (v: string) => <span style={{ color: "var(--fg)" }}>{v}</span>;
const axis = { stroke: "var(--muted)", fontSize: 11, tickLine: false, axisLine: false } as const;
const tooltipStyle = { contentStyle: { background: "var(--panel-solid)", border: "1px solid var(--glass-border)", borderRadius: 12, fontSize: 12, color: "var(--fg)", boxShadow: "0 12px 32px rgba(0,0,0,0.35)" }, itemStyle: { color: "var(--fg)" }, labelStyle: { color: "var(--muted)" }, cursor: { fill: "rgba(255,255,255,0.04)" } };
const grid = { stroke: "var(--grid)", strokeDasharray: "4 4" } as const;

/** Chart entrance animation, off when the user prefers reduced motion. */
const REDUCED = "(prefers-reduced-motion: reduce)";
function useAnimate() {
  return useSyncExternalStore(
    (cb) => { const m = window.matchMedia(REDUCED); m.addEventListener("change", cb); return () => m.removeEventListener("change", cb); },
    () => !window.matchMedia(REDUCED).matches,
    () => false,
  );
}

function Frame({ children, data, series, x, height }: { children: React.ReactNode; data: Datum[]; series: Series[]; x: string; height: number }) {
  const [table, setTable] = useState(false);
  return (
    <div className="relative">
      <button type="button" aria-label={table ? "Show chart" : "Show table"} title={table ? "Show chart" : "Show table"} onClick={() => setTable(!table)} className="absolute -top-1 right-0 z-10 rounded-[8px] p-1 text-muted hover:bg-panel-2">
        {table ? <BarChart3 className="h-3.5 w-3.5" /> : <Table2 className="h-3.5 w-3.5" />}
      </button>
      {table ? (
        <div className="overflow-auto" style={{ maxHeight: height }}>
          <table className="w-full text-[12.5px]">
            <thead className="text-muted"><tr><th className="py-1 text-left font-medium">{x}</th>{series.map((s) => <th key={s.key} className="py-1 text-right font-medium">{s.label}</th>)}</tr></thead>
            <tbody>{data.map((d, i) => <tr key={i} className="border-t"><td className="py-0.5">{String(d[x])}</td>{series.map((s) => <td key={s.key} className="tabular py-0.5 text-right">{d[s.key] === null ? "—" : String(d[s.key])}</td>)}</tr>)}</tbody>
          </table>
        </div>
      ) : <div style={{ height }}>{children}</div>}
    </div>
  );
}

export function BarViz({ data, x, series, height = 220, layout = "horizontal", colorBy }: { data: Datum[]; x: string; series: Series[]; height?: number; layout?: "horizontal" | "vertical"; colorBy?: string }) {
  const animate = useAnimate();
  const router = useRouter();
  const click = (d: { payload?: Datum }) => { if (d?.payload?.href) router.push(d.payload.href); };
  const vertical = layout === "vertical";
  // Horizontal bars get at least 22px per category so labels never overlap.
  if (vertical) height = Math.max(height, data.length * 22 + 50);
  return (
    <Frame data={data} series={series} x={x} height={height}>
      <ResponsiveContainer>
        <BarChart data={data} layout={vertical ? "vertical" : "horizontal"} margin={{ top: 8, right: 12, left: vertical ? 8 : -12, bottom: 0 }} barCategoryGap="25%">
          <CartesianGrid {...grid} vertical={vertical} horizontal={!vertical} />
          {vertical ? <><XAxis type="number" {...axis} /><YAxis type="category" dataKey={x} width={150} interval={0} {...axis} fontSize={11} /></> : <><XAxis dataKey={x} interval={0} {...axis} /><YAxis {...axis} /></>}
          <Tooltip {...tooltipStyle} />
          {series.length > 1 && <Legend formatter={legendText} wrapperStyle={{ fontSize: 11 }} />}
          {series.map((s, i) => (
            <Bar isAnimationActive={animate} animationDuration={700} key={s.key} dataKey={s.key} name={s.label} stackId={s.stack} fill={s.color ?? SERIES[i]} radius={s.stack ? 0 : vertical ? [0, 8, 8, 0] : [8, 8, 0, 0]} maxBarSize={vertical ? 14 : 16} stroke="var(--panel-solid)" strokeWidth={s.stack ? 2 : 0} onClick={click} style={{ cursor: "pointer" }}>
              {colorBy && i === 0 && data.map((d, j) => <Cell key={j} fill={STATUS[String(d[colorBy])] ?? s.color ?? SERIES[i]} />)}
            </Bar>
          ))}
        </BarChart>
      </ResponsiveContainer>
    </Frame>
  );
}

export function LineViz({ data, x, series, height = 220, yDomain }: { data: Datum[]; x: string; series: Series[]; height?: number; yDomain?: [number, number] }) {
  const animate = useAnimate();
  return (
    <Frame data={data} series={series} x={x} height={height}>
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
          <CartesianGrid {...grid} vertical={false} />
          <XAxis dataKey={x} {...axis} />
          <YAxis {...axis} domain={yDomain ?? ["auto", "auto"]} />
          <Tooltip {...tooltipStyle} cursor={{ stroke: "var(--muted)" }} />
          {series.length > 1 && <Legend formatter={legendText} wrapperStyle={{ fontSize: 11 }} />}
          {series.map((s, i) => <Line isAnimationActive={animate} animationDuration={700} key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color ?? SERIES[i]} strokeWidth={2} dot={false} activeDot={{ r: 4 }} />)}
        </LineChart>
      </ResponsiveContainer>
    </Frame>
  );
}

export function RadarViz({ data, x, series, height = 260, max = 5 }: { data: Datum[]; x: string; series: Series[]; height?: number; max?: number }) {
  const animate = useAnimate();
  return (
    <Frame data={data} series={series} x={x} height={height}>
      <ResponsiveContainer>
        <RadarChart data={data} outerRadius="72%">
          <PolarGrid stroke="var(--grid)" />
          <PolarAngleAxis dataKey={x} tick={{ fill: "var(--muted)", fontSize: 11 }} />
          <PolarRadiusAxis domain={[0, max]} tick={{ fill: "var(--muted)", fontSize: 10 }} axisLine={false} />
          <Tooltip {...tooltipStyle} />
          {series.length > 1 && <Legend formatter={legendText} wrapperStyle={{ fontSize: 11 }} />}
          {series.map((s, i) => <Radar isAnimationActive={animate} animationDuration={700} key={s.key} dataKey={s.key} name={s.label} stroke={s.color ?? SERIES[i]} fill={s.color ?? SERIES[i]} fillOpacity={i === 0 ? 0.25 : 0.05} strokeWidth={2} />)}
        </RadarChart>
      </ResponsiveContainer>
    </Frame>
  );
}

export function DonutViz({ data, nameKey, valueKey, height = 220, format }: { data: Datum[]; nameKey: string; valueKey: string; height?: number; format?: "php" }) {
  const animate = useAnimate();
  const router = useRouter();
  const fmt = (v: number) => format === "php" ? new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", notation: "compact" }).format(v) : String(v);
  return (
    <Frame data={data} series={[{ key: valueKey, label: valueKey }]} x={nameKey} height={height}>
      <ResponsiveContainer>
        <PieChart>
          <Pie isAnimationActive={animate} animationDuration={700} data={data} dataKey={valueKey} nameKey={nameKey} innerRadius="55%" outerRadius="85%" stroke="var(--panel-solid)" strokeWidth={2} cornerRadius={4} onClick={(d: { payload?: Datum }) => d?.payload?.href && router.push(d.payload.href)} style={{ cursor: "pointer" }}>
            {data.map((_, i) => <Cell key={i} fill={SERIES[i % 8]} />)}
          </Pie>
          <Tooltip {...tooltipStyle} formatter={(v) => fmt(Number(v))} />
          <Legend formatter={legendText} wrapperStyle={{ fontSize: 11 }} layout="vertical" align="right" verticalAlign="middle" />
        </PieChart>
      </ResponsiveContainer>
    </Frame>
  );
}

/** Smooth area chart with gradient fills (Vision UI style). */
export function AreaViz({ data, x, series, height = 240, yDomain, unit }: { data: Datum[]; x: string; series: Series[]; height?: number; yDomain?: [number, number]; unit?: string }) {
  const animate = useAnimate();
  const id = useId().replace(/:/g, "");
  return (
    <Frame data={data} series={series} x={x} height={height}>
      <ResponsiveContainer>
        <AreaChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
          <defs>
            {series.map((s, i) => (
              <linearGradient key={s.key} id={`${id}-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={s.color ?? SERIES[i]} stopOpacity={0.45} />
                <stop offset="100%" stopColor={s.color ?? SERIES[i]} stopOpacity={0} />
              </linearGradient>
            ))}
          </defs>
          <CartesianGrid {...grid} vertical={false} />
          <XAxis dataKey={x} {...axis} />
          <YAxis {...axis} domain={yDomain ?? ["auto", "auto"]} unit={unit} />
          <Tooltip {...tooltipStyle} cursor={{ stroke: "var(--muted)", strokeDasharray: "4 4" }} />
          {series.length > 1 && <Legend formatter={legendText} wrapperStyle={{ fontSize: 11 }} />}
          {series.map((s, i) => <Area isAnimationActive={animate} animationDuration={700} key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color ?? SERIES[i]} strokeWidth={2} fill={`url(#${id}-${s.key})`} dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--panel-solid)" }} connectNulls />)}
        </AreaChart>
      </ResponsiveContainer>
    </Frame>
  );
}
