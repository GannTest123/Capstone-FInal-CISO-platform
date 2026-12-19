import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
export const cn = (...v: ClassValue[]) => twMerge(clsx(v));

export const php = (n: number | string | null | undefined, opts: { compact?: boolean } = {}) => {
  if (n === null || n === undefined || n === "") return "—";
  const v = Number(n);
  return new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", maximumFractionDigits: 0, notation: opts.compact ? "compact" : "standard" }).format(v);
};
export const fmtDate = (d: Date | string | null | undefined) => (d ? new Date(d).toISOString().slice(0, 10) : "—");
export const fmtDateTime = (d: Date | string | null | undefined) => (d ? new Date(d).toISOString().replace("T", " ").slice(0, 16) + " UTC" : "—");
export const pct = (n: number, d = 1) => `${n.toFixed(d)}%`;

/** A date n days from the request time (server components; used for form defaults and look-back windows). */
export function daysFromNow(n: number): Date {
  return new Date(new Date().getTime() + n * 86_400_000);
}
