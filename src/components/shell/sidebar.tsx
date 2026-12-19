"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLocalStorage } from "@/hooks/use-local-storage";
import { ChevronsLeft, ChevronsRight, ShieldHalf } from "lucide-react";
import { Icon } from "./icons";
import type { NavGroup } from "@/lib/nav";
import { cn } from "@/lib/utils";

export function Sidebar({ nav }: { nav: NavGroup[] }) {
  const path = usePathname();
  const [stored, setStored] = useLocalStorage("nav-collapsed", "0");
  const collapsed = stored === "1";
  const toggle = () => setStored(collapsed ? "0" : "1");
  return (
    <aside className={cn("sticky top-0 flex h-screen shrink-0 flex-col border-r bg-panel transition-[width] duration-150", collapsed ? "w-12" : "w-60")}>
      <div className="flex h-11 items-center gap-2 border-b px-3">
        <ShieldHalf className="h-4 w-4 shrink-0 text-accent" />
        {!collapsed && <span className="truncate text-[13px] font-semibold">CISO Command Center</span>}
      </div>
      <nav className="flex-1 overflow-y-auto py-2" aria-label="Main">
        {nav.map((g) => (
          <div key={g.title} className="mb-2">
            {!collapsed && <div className="px-3 pb-0.5 pt-1 text-[10px] font-semibold uppercase tracking-wider text-muted">{g.title}</div>}
            {g.items.map((i) => {
              const active = path === i.href || path.startsWith(i.href + "/");
              return (
                <Link key={i.href} href={i.href} title={collapsed ? i.title : undefined} aria-current={active ? "page" : undefined}
                  className={cn("mx-1.5 flex items-center gap-2 rounded px-2 py-1 text-[12.5px] text-muted hover:bg-panel-2 hover:text-fg", active && "bg-panel-2 font-medium text-fg")}>
                  <Icon name={i.icon} className={cn("h-3.5 w-3.5 shrink-0", active && "text-accent")} />
                  {!collapsed && <span className="truncate">{i.title}</span>}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
      <button type="button" onClick={toggle} className="flex h-9 items-center justify-center border-t text-muted hover:text-fg" aria-label={collapsed ? "Expand navigation" : "Collapse navigation"}>
        {collapsed ? <ChevronsRight className="h-4 w-4" /> : <ChevronsLeft className="h-4 w-4" />}
      </button>
    </aside>
  );
}
