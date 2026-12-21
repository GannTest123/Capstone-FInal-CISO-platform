"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Bell, Moon, Search, Sun, LogOut, Command, ChevronRight, Menu, Settings } from "lucide-react";
import { OPEN_NAV_EVENT } from "./sidebar";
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
  const crumb = nav.find((n) => !n.href.includes("?") && (path === n.href || path.startsWith(n.href + "/")));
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
    <header className="sticky top-0 z-30 px-4 pt-4">
      <div className="flex min-h-[60px] items-center gap-2 rounded-[18px] border border-white/[0.06] bg-[linear-gradient(123deg,rgba(255,255,255,0)_-22%,rgba(255,255,255,0.04)_70%)] px-3 py-2 shadow-[0_8px_32px_rgba(0,0,0,0.12)] backdrop-blur-[42px] sm:gap-3 sm:px-4">
      <button type="button" onClick={() => window.dispatchEvent(new Event(OPEN_NAV_EVENT))} className="rounded-[10px] p-1.5 text-muted hover:bg-panel-2 hover:text-fg lg:hidden" aria-label="Open navigation"><Menu className="h-5 w-5" /></button>
      <div className="min-w-0">
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1 text-[12px] text-muted">
          {crumb ? <><span className="hidden sm:inline">{crumb.group}</span><ChevronRight className="hidden h-3 w-3 sm:inline" /><Link href={crumb.href} className="truncate hover:text-fg">{crumb.title}</Link>
            {path !== crumb.href && <><ChevronRight className="h-3 w-3" /><span className="truncate">{decodeURIComponent(path.slice(crumb.href.length + 1))}</span></>}</>
            : <span>{path === "/search" ? "Search" : ""}</span>}
        </nav>
        <div className="truncate text-[14px] font-bold">{crumb ? (path === crumb.href ? crumb.title : decodeURIComponent(path.slice(crumb.href.length + 1))) : path === "/search" ? "Search" : ""}</div>
      </div>
      <form action="/search" className="relative ml-auto hidden w-64 md:block xl:w-80" role="search">
        <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-muted" />
        <input name="q" aria-label="Global search" placeholder="Search risks, findings, assets, vendors…" className="w-full rounded-[15px] border border-white/10 bg-panel-solid/80 py-2 pl-8 pr-14 text-[13px] outline-none transition-colors focus:border-accent" />
        <button type="button" onClick={() => setOpen("palette")} className="absolute right-2 top-1.5 flex items-center gap-0.5 rounded-md border px-1 py-0.5 text-[11px] text-muted"><Command className="h-2.5 w-2.5" />K</button>
      </form>
      <button type="button" onClick={() => setOpen("palette")} className="ml-auto rounded-[10px] p-1.5 text-muted hover:bg-panel-2 md:hidden" aria-label="Search"><Search className="h-4 w-4" /></button>
      {nav.some((n) => n.href === "/admin/settings") && <Link href="/admin/settings" className="rounded-[10px] p-1.5 text-muted hover:bg-panel-2 hover:text-fg" aria-label="System settings" title="System settings"><Settings className="h-4 w-4" /></Link>}
      <button type="button" onClick={toggleTheme} className="rounded-[10px] p-1.5 text-muted hover:bg-panel-2" aria-label="Toggle dark mode">
        <Sun className="hidden h-4 w-4 dark:block" /><Moon className="h-4 w-4 dark:hidden" />
      </button>
      <div className="relative">
        <button type="button" onClick={() => setOpen(open === "notes" ? null : "notes")} className="relative rounded-[10px] p-1.5 text-muted hover:bg-panel-2" aria-label={`Notifications, ${unread} unread`}>
          <Bell className="h-4 w-4" />
          {unread > 0 && <span className="absolute -right-0.5 -top-0.5 rounded-full bg-bad px-1 text-[10px] font-semibold text-white">{unread}</span>}
        </button>
        {open === "notes" && (
          <div className="absolute right-0 top-10 w-[min(24rem,calc(100vw-2rem))] glass-solid rounded-[16px]">
            <div className="flex items-center justify-between border-b px-3 py-2 text-[13px] font-semibold">Notifications
              {unread > 0 && <button type="button" className="text-[12px] font-normal text-accent" onClick={() => start(async () => { await markNotificationsRead(); router.refresh(); })}>Mark all read</button>}
            </div>
            <ul className="max-h-96 overflow-y-auto">
              {notifications.length === 0 && <li className="px-3 py-4 text-center text-[13px] text-muted">No notifications</li>}
              {notifications.map((n) => (
                <li key={n.id} className={cn("border-b px-3 py-2 text-[13px] last:border-0", !n.read && "bg-panel-2/60")}>
                  <div className="flex items-center gap-2"><Badge value={n.severity} /><span className="font-medium">{n.title}</span></div>
                  <p className="mt-0.5 text-muted">{n.body}</p>
                  {n.link && <Link href={n.link} onClick={() => setOpen(null)} className="text-[12px] text-accent">Open</Link>}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <div className="relative">
        <button type="button" onClick={() => setOpen(open === "user" ? null : "user")} className="flex items-center gap-2 rounded-[12px] px-1.5 py-1 hover:bg-panel-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-[12px] bg-brand text-[12px] font-bold text-white">{user.name.split(" ").map((p) => p[0]).slice(0, 2).join("")}</span>
          <span className="hidden text-left leading-tight xl:block"><span className="block text-[13px]">{user.name}</span><span className="block text-[11px] text-muted">{user.roleName}{user.departmentCode !== user.roleName && ` · ${user.departmentCode}`}</span></span>
        </button>
        {open === "user" && (
          <div className="absolute right-0 top-11 w-48 glass-solid rounded-[16px] p-1">
            <form action={logout}><button className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-[13px] hover:bg-panel-2"><LogOut className="h-3.5 w-3.5" />Sign out</button></form>
          </div>
        )}
      </div>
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
      <div role="dialog" aria-label="Command palette" className="w-[min(560px,calc(100vw-2rem))] glass-solid rounded-[20px]" onClick={(e) => e.stopPropagation()}>
        <input ref={ref} value={q} onChange={(e) => { setQ(e.target.value); setI(0); }} placeholder="Go to page, or type and press Enter to search…"
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setI((x) => Math.min(x + 1, items.length - 1)); }
            if (e.key === "ArrowUp") { e.preventDefault(); setI((x) => Math.max(x - 1, 0)); }
            if (e.key === "Enter") go(items[i] ? items[i].href : `/search?q=${encodeURIComponent(q)}`);
          }}
          className="w-full border-b bg-transparent px-3 py-2.5 text-[14px] outline-none" />
        <ul className="max-h-80 overflow-y-auto p-1">
          {items.map((n, idx) => (
            <li key={n.href}>
              <button type="button" onMouseEnter={() => setI(idx)} onClick={() => go(n.href)} className={cn("flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[13.5px]", idx === i && "bg-panel-2")}>
                <Icon name={n.icon} className="h-3.5 w-3.5 text-muted" /><span>{n.title}</span><span className="ml-auto text-[12px] text-muted">{n.group}</span>
              </button>
            </li>
          ))}
          {q && <li><button type="button" onClick={() => go(`/search?q=${encodeURIComponent(q)}`)} className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[13.5px] text-muted hover:bg-panel-2"><Search className="h-3.5 w-3.5" />Search records for “{q}”</button></li>}
        </ul>
      </div>
    </div>
  );
}
