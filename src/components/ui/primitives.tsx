import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

export function Card({ title, actions, children, className, subtitle }: { title?: ReactNode; subtitle?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-md border bg-panel", className)}>
      {(title || actions) && (
        <header className="flex items-center justify-between gap-2 border-b px-3 py-2">
          <div className="min-w-0">
            {title && <h2 className="truncate text-[13px] font-semibold">{title}</h2>}
            {subtitle && <p className="truncate text-[11px] text-muted">{subtitle}</p>}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className="p-3">{children}</div>
    </section>
  );
}

const TONE: Record<string, string> = {
  CRITICAL: "bg-bad/15 text-bad border-bad/30", HIGH: "bg-warn/15 text-warn border-warn/30", MEDIUM: "bg-info/10 text-info border-info/30", LOW: "bg-ok/10 text-ok border-ok/30",
  GREEN: "bg-ok/15 text-ok border-ok/30", AMBER: "bg-warn/15 text-warn border-warn/30", RED: "bg-bad/15 text-bad border-bad/30", GRAY: "bg-gray/15 text-muted border-gray/30", BLUE: "bg-info/15 text-info border-info/30",
  CONFIRMED: "bg-ok/15 text-ok border-ok/30", SUSPECTED: "bg-warn/15 text-warn border-warn/30", UNKNOWN: "bg-info/15 text-info border-info/30", NOT_APPLICABLE: "bg-gray/15 text-muted border-gray/30",
  AI: "bg-ai/15 text-ai border-ai/30", SYNTHETIC: "bg-ai/10 text-ai border-ai/30",
};
const GOOD = /^(COMPLIANT|CURRENT|APPROVED|DONE|CLOSED|VERIFIED|REMEDIATED|PASSED|COVERED|SUCCEEDED|ASSESSED|COMPLETED|INTEGRATED|EFFECTIVE|KEEP|AVAILABLE|IMPLEMENTED|PASS|RESOLVED|ACTIVE|CONFIGURED)$/;
const WARN = /^(PARTIAL|DUE|IN_REVIEW|IN_PROGRESS|PENDING.*|SECURITY_REVIEW|RISK_REVIEW|BUSINESS_APPROVAL|PERIODIC_REVIEW|MONITORING|OPTIMIZE|CONSOLIDATE|INVESTIGATE|AT_RISK|UNDER_REVIEW|DRAFT|SUBMITTED|CONTAINED|RETEST_PENDING|PARTIALLY_EFFECTIVE|EVIDENCE_GAP|MOCK|RUNNING|QUEUED|PLANNED|REOPENED|MODERATE)$/;
const BAD = /^(NON_COMPLIANT|OVERDUE|EXPIRED|REJECTED|FAILED|NOT_COVERED|UNASSESSED|NOT_INTEGRATED|INEFFECTIVE|REPLACE|RETIRE|MISSING|OPEN|NOT_STARTED|NOT_TESTED|FAIL|NO_EVIDENCE|ERROR|NOT_IMPLEMENTED|NOT_CONFIGURED)$/;

export function Badge({ value, className, title }: { value: string | null | undefined; className?: string; title?: string }) {
  if (!value) return <span className="text-muted">—</span>;
  const tone = TONE[value] ?? (GOOD.test(value) ? TONE.GREEN : WARN.test(value) ? TONE.AMBER : BAD.test(value) ? TONE.RED : "bg-panel-2 text-muted border-border");
  return <span title={title} className={cn("inline-flex items-center whitespace-nowrap rounded border px-1.5 py-px text-[10.5px] font-medium uppercase tracking-wide", tone, className)}>{value.replaceAll("_", " ")}</span>;
}

export function Stat({ label, value, sub, tone, href }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "ok" | "warn" | "bad" | "info" | "ai"; href?: string }) {
  const color = tone ? { ok: "text-ok", warn: "text-warn", bad: "text-bad", info: "text-info", ai: "text-ai" }[tone] : "";
  const inner = (
    <div className="rounded-md border bg-panel px-3 py-2 transition-colors hover:border-accent/50">
      <div className="truncate text-[11px] text-muted">{label}</div>
      <div className={cn("tabular text-xl font-semibold leading-tight", color)}>{value}</div>
      {sub && <div className="truncate text-[11px] text-muted">{sub}</div>}
    </div>
  );
  return href ? <a href={href} className="block">{inner}</a> : inner;
}

export function StatGrid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">{children}</div>;
}

export function PageHeader({ title, description, actions, synthetic = true }: { title: string; description?: string; actions?: ReactNode; synthetic?: boolean }) {
  return (
    <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
      <div>
        <h1 className="text-lg font-semibold tracking-tight">{title}</h1>
        {description && <p className="text-[12px] text-muted">{description}</p>}
      </div>
      <div className="flex items-center gap-2">
        {synthetic && <Badge value="SYNTHETIC" title="All demonstration data is synthetic" />}
        {actions}
      </div>
    </div>
  );
}

export function Empty({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded border border-dashed py-8 text-center">
      <div className="text-[13px] font-medium">{title}</div>
      {hint && <div className="mt-1 max-w-md text-[12px] text-muted">{hint}</div>}
    </div>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "warn" | "ai" | "bad"; children: ReactNode }) {
  const t = { info: "border-info/30 bg-info/5", warn: "border-warn/30 bg-warn/5", ai: "border-ai/30 bg-ai/5", bad: "border-bad/30 bg-bad/5" }[tone];
  return <div className={cn("rounded-md border px-3 py-2 text-[12px]", t)}>{children}</div>;
}

export const btn = "inline-flex items-center gap-1.5 rounded border bg-panel px-2.5 py-1 text-[12px] font-medium hover:bg-panel-2 disabled:opacity-50 disabled:cursor-not-allowed";
export const btnPrimary = "inline-flex items-center gap-1.5 rounded bg-accent px-2.5 py-1 text-[12px] font-medium text-white hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed dark:text-[#0b1020]";
export const input = "w-full rounded border bg-panel px-2 py-1 text-[12px] outline-none focus:border-accent";
export const label = "mb-0.5 block text-[11px] font-medium text-muted";

export function KV({ items, cols = 3 }: { items: [string, ReactNode][]; cols?: 2 | 3 | 4 }) {
  const c = { 2: "md:grid-cols-2", 3: "md:grid-cols-3", 4: "md:grid-cols-4" }[cols];
  return (
    <dl className={cn("grid grid-cols-1 gap-x-4 gap-y-2", c)}>
      {items.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="text-[10.5px] uppercase tracking-wide text-muted">{k}</dt>
          <dd className="break-words text-[12.5px]">{v === null || v === undefined || v === "" ? <span className="text-muted">—</span> : v}</dd>
        </div>
      ))}
    </dl>
  );
}
