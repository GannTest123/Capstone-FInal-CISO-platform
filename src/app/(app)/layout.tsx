import { Sidebar } from "@/components/shell/sidebar";
import { Topbar } from "@/components/shell/topbar";
import { requirePage } from "@/server/guard";
import { prisma } from "@/server/db";
import { NAV } from "@/lib/nav";
import { can } from "@/lib/rbac";
import { AgentFab } from "@/components/ai/agent-fab";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requirePage();
  // Only show pages the role may open; the pages enforce the same check server-side.
  const nav = NAV.map((g) => ({ ...g, items: g.items.filter((i) => can(user, i.perm)) })).filter((g) => g.items.length);
  const notes = await prisma.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 20 });
  return (
    <div className="flex min-h-screen">
      <Sidebar nav={nav} user={{ name: user.name, roleName: user.roleName, departmentCode: user.departmentCode }} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          user={{ name: user.name, roleName: user.roleName, departmentCode: user.departmentCode }}
          nav={nav.flatMap((g) => g.items.map((i) => ({ ...i, group: g.title })))}
          notifications={notes.map((n) => ({ ...n, createdAt: n.createdAt.toISOString() }))}
        />
        <main className="mx-auto w-full max-w-[1680px] flex-1 px-4 pb-6 pt-5">{children}</main>
        <footer className="px-4 pb-4 pt-1 text-[12px] text-muted">Synthetic demonstration environment · Bangko Demo Digital Bank is fictional · AI agents are advisory and read-only</footer>
      </div>
      {can(user, "agent:use") && <AgentFab />}
    </div>
  );
}
