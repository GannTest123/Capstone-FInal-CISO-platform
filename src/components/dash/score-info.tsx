"use client";
import { useEffect, useRef, useState } from "react";
import { Info } from "lucide-react";

export interface ScoreDocView { calc: string; source: string; scope: string; asOf: string }

/** "How is this calculated?" popover: calculation, data source, scope and computation time. */
export function ScoreInfo({ doc, label }: { doc: ScoreDocView; label: string }) {
  const [open, setOpen] = useState(false);
  const [alignRight, setAlignRight] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", key); };
  }, [open]);
  return (
    <div ref={ref} className="relative inline-flex">
      <button type="button" onClick={(e) => {
          e.preventDefault(); e.stopPropagation();
          // Open towards whichever side has room for the 18rem panel.
          setAlignRight((ref.current?.getBoundingClientRect().left ?? 0) + 300 > window.innerWidth);
          setOpen(!open);
        }} aria-expanded={open} aria-label={`How ${label} is calculated`} title="How is this calculated?"
        className="rounded-full p-0.5 text-muted transition-colors hover:text-fg"><Info className="h-3.5 w-3.5" /></button>
      {open && (
        <div role="dialog" aria-label={`${label}: calculation`} className={`glass-solid animate-rise absolute top-6 z-30 w-72 max-w-[calc(100vw-2rem)] ${alignRight ? "right-0" : "left-0"} rounded-[14px] p-3 text-left text-[12.5px] leading-snug`}>
          <p className="mb-1 font-semibold">{label}</p>
          <dl className="space-y-1.5">
            <div><dt className="text-[11.5px] font-semibold uppercase tracking-wide text-muted">Calculation</dt><dd>{doc.calc}</dd></div>
            <div><dt className="text-[11.5px] font-semibold uppercase tracking-wide text-muted">Data source</dt><dd>{doc.source}</dd></div>
            <div><dt className="text-[11.5px] font-semibold uppercase tracking-wide text-muted">Scope</dt><dd>{doc.scope}</dd></div>
            <div><dt className="text-[11.5px] font-semibold uppercase tracking-wide text-muted">Last updated</dt><dd>{doc.asOf.slice(0, 16).replace("T", " ")} UTC (computed live)</dd></div>
          </dl>
        </div>
      )}
    </div>
  );
}
