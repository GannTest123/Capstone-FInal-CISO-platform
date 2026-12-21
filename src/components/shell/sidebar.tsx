"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useLocalStorage } from "@/hooks/use-local-storage";
import { ChevronsLeft, ChevronsRight, ShieldHalf, X } from "lucide-react";
import { Icon } from "./icons";
import type { NavGroup } from "@/lib/nav";
import { cn } from "@/lib/utils";

/** Event the top bar's menu button sends to open the mobile navigation drawer. */
export const OPEN_NAV_EVENT = "nav:open";

interface UserLite { name: string; roleName: string; departmentCode: string }

function NavBody({ nav, collapsed, user, onNavigate }: { nav: NavGroup[]; collapsed: boolean; user: UserLite; onNavigate?: () => void }) {
  const path = usePathname();
  return (
    <>
      <div className={cn("flex items-center gap-2.5 pb-4 pt-5", collapsed ? "justify-center px-2" : "px-5")}>
        <span className="icon-box h-9 w-9 shrink-0"><ShieldHalf className="h-5 w-5" /></span>
        {!collapsed && (
          <span className="min-w-0 leading-tight">
            <span className="block truncate bg-gradient-to-r from-fg to-muted bg-clip-text text-[14px] font-bold uppercase tracking-[0.12em] text-transparent">CISO Command</span>
            <span className="block text-[11px] font-medium uppercase tracking-[0.2em] text-muted">Center</span>
          </span>
        )}
      </div>
      <div className="mx-5 mb-2 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent" />
      <nav className="flex-1 overflow-y-auto px-3 pb-3" aria-label="Main">
        {nav.map((g) => (
          <div key={g.title} className="mb-2">
            {!collapsed ? <div className="px-3 pb-1 pt-3 text-[11.5px] font-bold uppercase tracking-[0.1em] text-muted">{g.title}</div> : <div className="mx-3 my-2 h-px bg-white/10" />}
            {g.items.map((i) => {
              const active = !i.href.includes("?") && (path === i.href || path.startsWith(i.href + "/"));
              return (
                <Link key={i.href} href={i.href} onClick={onNavigate} title={collapsed ? i.title : undefined} aria-current={active ? "page" : undefined}
                  className={cn("group mb-0.5 flex items-center gap-3 rounded-[15px] px-2.5 py-1.5 text-[13.5px] transition-colors duration-200",
                    collapsed && "justify-center px-0",
                    active ? "bg-panel-2 font-semibold text-fg shadow-[0_8px_24px_rgba(0,0,0,0.25)]" : "text-muted hover:bg-panel-2/60 hover:text-fg")}>
                  <span className={cn("flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[12px] transition-colors duration-200",
                    active ? "bg-brand text-white" : "bg-panel-2 text-accent group-hover:text-fg")}>
                    <Icon name={i.icon} className="h-[15px] w-[15px]" />
                  </span>
                  {!collapsed && <span className="truncate">{i.title}</span>}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
      {!collapsed && (
        <div className="mx-3 mb-2 rounded-[15px] bg-gradient-to-br from-brand/35 to-ai/20 p-3">
          <div className="text-[13px] font-semibold">{user.name}</div>
          <div className="text-[12px] text-muted">{user.roleName}{user.departmentCode !== user.roleName && ` · ${user.departmentCode}`}</div>
          <div className="mt-1 text-[11.5px] text-muted">Synthetic demonstration data</div>
        </div>
      )}
    </>
  );
}

export function Sidebar({ nav, user }: { nav: NavGroup[]; user: UserLite }) {
  const path = usePathname();
  const [stored, setStored] = useLocalStorage("nav-collapsed", "0");
  const collapsed = stored === "1";
  const [drawer, setDrawer] = useState(false);

  useEffect(() => {
    const open = () => setDrawer(true);
    window.addEventListener(OPEN_NAV_EVENT, open);
    return () => window.removeEventListener(OPEN_NAV_EVENT, open);
  }, []);
  // Close the drawer when the route changes (adjusting state during render).
  const [lastPath, setLastPath] = useState(path);
  if (path !== lastPath) { setLastPath(path); setDrawer(false); }
  useEffect(() => {
    if (!drawer) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setDrawer(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawer]);

  return (
    <>
      {/* Desktop: floating glass panel. */}
      <div className={cn("sticky top-0 hidden h-screen shrink-0 p-4 pr-0 transition-[width] duration-300 ease-[var(--ease-ui)] lg:block", collapsed ? "w-[100px]" : "w-[284px]")}>
        <aside className="glass flex h-full flex-col overflow-hidden rounded-[20px]">
          <NavBody nav={nav} collapsed={collapsed} user={user} />
          <button type="button" onClick={() => setStored(collapsed ? "0" : "1")} className="flex h-10 items-center justify-center border-t text-muted transition-colors hover:text-fg" aria-label={collapsed ? "Expand navigation" : "Collapse navigation"}>
            {collapsed ? <ChevronsRight className="h-4 w-4" /> : <ChevronsLeft className="h-4 w-4" />}
          </button>
        </aside>
      </div>
      {/* Mobile and tablet: drawer. */}
      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <button type="button" aria-label="Close navigation" className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setDrawer(false)} />
          <aside className="glass-solid animate-rise absolute inset-y-3 left-3 flex w-[280px] max-w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-[20px]">
            <button type="button" onClick={() => setDrawer(false)} className="absolute right-3 top-3 rounded-[10px] p-1.5 text-muted hover:bg-panel-2 hover:text-fg" aria-label="Close navigation"><X className="h-4 w-4" /></button>
            <NavBody nav={nav} collapsed={false} user={user} onNavigate={() => setDrawer(false)} />
          </aside>
        </div>
      )}
    </>
  );
}
