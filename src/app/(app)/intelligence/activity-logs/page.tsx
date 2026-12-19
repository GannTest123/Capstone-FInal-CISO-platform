import { daysFromNow } from "@/lib/utils";
import { requirePage } from "@/server/guard";
import { prisma } from "@/server/db";
import { Card, PageHeader, Stat, StatGrid } from "@/components/ui/primitives";
import { DataTable } from "@/components/ui/data-table";

export default async function ActivityLogs() {
  await requirePage("logs:read");
  const since = daysFromNow(-7);
  const [logs, total, failed] = await Promise.all([
    prisma.auditLog.findMany({ include: { actor: { include: { role: true } } }, orderBy: { createdAt: "desc" }, take: 1000 }),
    prisma.auditLog.count(), prisma.auditLog.count({ where: { action: "auth.login_failed", createdAt: { gte: since } } }),
  ]);
  return (
    <div className="space-y-3">
      <PageHeader title="Activity Logs" description="Append-only audit trail of sign-ins, changes, approvals, exports and AI usage (latest 1,000 shown)" synthetic={false} />
      <StatGrid>
        <Stat label="Events (all time)" value={total.toLocaleString()} />
        <Stat label="Failed sign-ins (7 days)" value={failed} tone={failed ? "warn" : undefined} />
        <Stat label="Denied approvals" value={logs.filter((l) => l.action.endsWith(".denied")).length} />
        <Stat label="Exports" value={logs.filter((l) => l.action.startsWith("export.")).length} />
        <Stat label="AI requests" value={logs.filter((l) => l.action === "agent.ask").length} tone="ai" />
        <Stat label="Admin changes" value={logs.filter((l) => l.action.startsWith("admin.")).length} />
      </StatGrid>
      <Card title="Events">
        <DataTable exportName="audit-log" rows={logs.map((l) => ({ at: l.createdAt.toISOString().replace("T", " ").slice(0, 19), actor: l.actor?.name ?? "system", role: l.actor?.role.name ?? null, action: l.action, entity: l.entityType, entityId: l.entityId, detail: JSON.stringify(l.detail).slice(0, 200) }))}
          columns={[{ key: "at", label: "Time (UTC)", type: "mono" }, { key: "actor", label: "Actor", filter: true }, { key: "role", label: "Role" }, { key: "action", label: "Action", filter: true }, { key: "entity", label: "Entity", filter: true }, { key: "entityId", label: "ID", type: "mono" }, { key: "detail", label: "Detail", type: "mono" }]} />
      </Card>
    </div>
  );
}
