"use client";
// Customisable dashboard: users hide/show widgets; the choice is kept in localStorage.
import { useState, Children, isValidElement } from "react";
import { useLocalStorage } from "@/hooks/use-local-storage";
import { SlidersHorizontal } from "lucide-react";
import { btn } from "@/components/ui/primitives";

export function WidgetToggles({ ids, children }: { ids: { id: string; title: string }[]; children: React.ReactNode }) {
  const [raw, setRaw] = useLocalStorage("dash-hidden", "[]");
  let hidden: string[] = [];
  try { hidden = JSON.parse(raw); } catch { /* ignore corrupt value */ }
  const [open, setOpen] = useState(false);
  const toggle = (id: string) => { const next = hidden.includes(id) ? hidden.filter((x) => x !== id) : [...hidden, id]; setRaw(JSON.stringify(next)); };
  return (
    <div>
      <div className="mb-2 flex items-center justify-end gap-2">
        <span className="text-[12px] text-muted">{ids.length - hidden.length} of {ids.length} widgets shown</span>
        <button type="button" className={btn} onClick={() => setOpen(!open)}><SlidersHorizontal className="h-3.5 w-3.5" />Customise</button>
      </div>
      {open && (
        <div className="glass mb-3 grid grid-cols-2 gap-1 rounded-[16px] p-3 text-[13px] md:grid-cols-4">
          {ids.map((w) => <label key={w.id} className="flex items-center gap-1.5"><input type="checkbox" checked={!hidden.includes(w.id)} onChange={() => toggle(w.id)} />{w.title}</label>)}
        </div>
      )}
      <div className="grid gap-5 lg:grid-cols-2 xl:grid-cols-3 [&>*]:min-w-0">
        {Children.toArray(children).filter((c) => !(isValidElement(c) && hidden.includes((c.props as { "data-widget"?: string })["data-widget"] ?? "")))}
      </div>
    </div>
  );
}
