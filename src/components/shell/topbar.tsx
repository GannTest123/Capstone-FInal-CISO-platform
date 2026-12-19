"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Bell, Moon, Search, Sun, LogOut, Command, ChevronRight } from "lucide-react";
import { logout, setTheme } from "@/app/actions/auth";
import { markNotificationsRead } from "@/app/actions/notifications";
import { Icon } from "./icons";
import { Badge } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

interface NavLite { title: string; href: string; icon: string; group: string; description: string }
interface Note { id: string; title: string; body: string; link: string | null; severity: string; read: boolean; createdAt: string }

export function Topbar({ user, nav, notifications }: { user: { name: string; roleName: string; departmentCode: string }; nav: NavLite[]; notifications: Note[] }) {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState<null | "notes" | "user" | "palette">(null);
  const [, start] = useTransition();
  const crumb = nav.find((n) => path === n.href || path.startsWith(n.href + "/"));
  const unread = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen((o) => (o === "palette" ? null : "palette")); }
      if (e.key === "Escape") setOpen(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const toggleTheme = () => {
    const dark = document.documentElement.classList.toggle("dark");
    document.documentElement.style.colorScheme = dark ? "dark" : "light";
    start(() => setTheme(dark ? "dark" : "light"));
  };

  return (
    <header className="sticky top-0 z-30 flex h-11 items-center gap-3 border-b bg-panel/95 px-4 backdrop-blur">
      <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1 text-[12px] text-muted">
        {crumb ? <><span>{crumb.group}</span><ChevronRight className="h-3 w-3" /><Link href={crumb.href} className="truncate text-fg">{crumb.title}</Link>
          {path !== crumb.href && <><ChevronRight className="h-3 w-3" /><span className="truncate">{decodeURIComponent(path.slice(crumb.href.length + 1))}</span></>}</>
          : <span className="text-fg">{path === "/search" ? "Search" : ""}</span>}
      </nav>
      <form action="/search" className="relative ml-auto w-72" role="search">
        <Search className="pointer-events-none absolute left-2 top-1.5 h-3.5 w-3.5 text-muted" />
        <input name="q" aria-label="Global search" placeholder="Search risks, findings, assets, vendors…" className="w-full rounded border bg-panel-2 py-1 pl-7 pr-14 text-[12px] outline-none focus:border-accent" />
        <button type="button" onClick={() => setOpen("palette")} className="absolute right-1 top-1 flex items-center gap-0.5 rounded border px-1 text-[10px] text-muted"><Command className="h-2.5 w-2.5" />K</button>
      </form>
      <button type="button" onClick={toggleTheme} className="rounded p-1.5 text-muted hover:bg-panel-2" aria-label="Toggle dark mode">
        <Sun className="hidden h-4 w-4 dark:block" /><Moon className="h-4 w-4 dark:hidden" />
      </button>
      <div className="relative">
        <button type="button" onClick={() => setOpen(open === "notes" ? null : "notes")} className="relative rounded p-1.5 text-muted hover:bg-panel-2" aria-label={`Notifications, ${unread} unread`}>
          <Bell className="h-4 w-4" />
          {unread > 0 && <span className="absolute -right-0.5 -top-0.5 rounded-full bg-bad px-1 text-[9px] font-semibold text-white">{unread}</span>}
        </button>
        {open === "notes" && (
          <div className="absolute right-0 top-9 w-96 rounded-md border bg-panel shadow-lg">
            <div className="flex items-center justify-between border-b px-3 py-2 text-[12px] font-semibold">Notifications
              {unread > 0 && <button type="button" className="text-[11px] font-normal text-accent" onClick={() => start(async () => { await markNotificationsRead(); router.refresh(); })}>Mark all read</button>}
            </div>
            <ul className="max-h-96 overflow-y-auto">
              {notifications.length === 0 && <li className="px-3 py-4 text-center text-[12px] text-muted">No notifications</li>}
              {notifications.map((n) => (
                <li key={n.id} className={cn("border-b px-3 py-2 text-[12px] last:border-0", !n.read && "bg-panel-2/60")}>
                  <div className="flex items-center gap-2"><Badge value={n.severity} /><span className="font-medium">{n.title}</span></div>
                  <p className="mt-0.5 text-muted">{n.body}</p>
                  {n.link && <Link href={n.link} onClick={() => setOpen(null)} className="text-[11px] text-accent">Open</Link>}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <div className="relative">
        <button type="button" onClick={() => setOpen(open === "user" ? null : "user")} className="flex items-center gap-2 rounded px-1.5 py-1 hover:bg-panel-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-accent/20 text-[11px] font-semibold text-accent">{user.name.split(" ").map((p) => p[0]).slice(0, 2).join("")}</span>
          <span className="hidden text-left leading-tight md:block"><span className="block text-[12px]">{user.name}</span><span className="block text-[10px] text-muted">{user.roleName} · {user.departmentCode}</span></span>
        </button>
        {open === "user" && (
          <div className="absolute right-0 top-9 w-48 rounded-md border bg-panel p-1 shadow-lg">
            <form action={logout}><button className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-[12px] hover:bg-panel-2"><LogOut className="h-3.5 w-3.5" />Sign out</button></form>
          </div>
        )}
      </div>
      {open === "palette" && <Palette nav={nav} onClose={() => setOpen(null)} />}
    </header>
  );
}

function Palette({ nav, onClose }: { nav: NavLite[]; onClose: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [i, setI] = useState(0);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => ref.current?.focus(), []);
  const items = nav.filter((n) => (n.title + " " + n.group + " " + n.description).toLowerCase().includes(q.toLowerCase())).slice(0, 12);
  const go = (href: string) => { onClose(); router.push(href); };
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 pt-24" onClick={onClose}>
      <div role="dialog" aria-label="Command palette" className="w-[520px] rounded-md border bg-panel shadow-xl" onClick={(e) => e.stopPropagation()}>
        <input ref={ref} value={q} onChange={(e) => { setQ(e.target.value); setI(0); }} placeholder="Go to page, or type and press Enter to search…"
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setI((x) => Math.min(x + 1, items.length - 1)); }
            if (e.key === "ArrowUp") { e.preventDefault(); setI((x) => Math.max(x - 1, 0)); }
            if (e.key === "Enter") go(items[i] ? items[i].href : `/search?q=${encodeURIComponent(q)}`);
          }}
          className="w-full border-b bg-transparent px-3 py-2.5 text-[13px] outline-none" />
        <ul className="max-h-80 overflow-y-auto p-1">
          {items.map((n, idx) => (
            <li key={n.href}>
              <button type="button" onMouseEnter={() => setI(idx)} onClick={() => go(n.href)} className={cn("flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[12.5px]", idx === i && "bg-panel-2")}>
                <Icon name={n.icon} className="h-3.5 w-3.5 text-muted" /><span>{n.title}</span><span className="ml-auto text-[11px] text-muted">{n.group}</span>
              </button>
            </li>
          ))}
          {q && <li><button type="button" onClick={() => go(`/search?q=${encodeURIComponent(q)}`)} className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[12.5px] text-muted hover:bg-panel-2"><Search className="h-3.5 w-3.5" />Search records for “{q}”</button></li>}
        </ul>
      </div>
    </div>
  );
}
