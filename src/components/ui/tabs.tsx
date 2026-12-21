import Link from "next/link";
import { cn } from "@/lib/utils";
export function Tabs({ base, tabs, active }: { base: string; tabs: [string, string][]; active: string }) {
  return (
    <div className="mb-3 flex gap-1 border-b">
      {tabs.map(([k, l]) => <Link key={k} href={`${base}?tab=${k}`} className={cn("-mb-px border-b-2 px-3 py-1.5 text-[13.5px]", active === k ? "border-accent font-medium" : "border-transparent text-muted hover:text-fg")}>{l}</Link>)}
    </div>
  );
}
