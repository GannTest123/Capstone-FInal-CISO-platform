import { requirePage } from "@/server/guard";
import { prisma } from "@/server/db";
import { Card, PageHeader, Stat, StatGrid, Notice } from "@/components/ui/primitives";
import { DataTable } from "@/components/ui/data-table";
import { LineViz } from "@/components/charts/charts";

export default async function Team() {
  await requirePage("team:read");
  const now = new Date();
  const [depts, vulns, tasks, findings, snaps] = await Promise.all([
    prisma.department.findMany({ orderBy: { code: "asc" } }),
    prisma.vulnerability.findMany({ select: { departmentId: true, status: true, detectedAt: true, remediatedAt: true, slaDueAt: true, reopenedCount: true } }),
    prisma.remediationTask.findMany({ include: { assignee: true } }),
    prisma.finding.findMany({ select: { status: true, dueDate: true, technicalOwner: { select: { departmentId: true } } } }),
    prisma.metricSnapshot.findMany({ where: { metric: "vuln_sla_pct", departmentId: { not: null } }, include: { department: true }, orderBy: { period: "asc" } }),
  ]);
  const OPEN = ["OPEN", "IN_PROGRESS", "REOPENED"];
  const rows = depts.map((d) => {
    const vs = vulns.filter((v) => v.departmentId === d.id); const c = vs.filter((v) => v.remediatedAt);
    const fs = findings.filter((f) => f.technicalOwner?.departmentId === d.id);
    const ts = tasks.filter((t) => t.assignee?.departmentId === d.id);
    return { team: d.code, name: d.name, vulnsClosed: c.length, withinSla: c.length ? (c.filter((v) => v.remediatedAt! <= v.slaDueAt).length / c.length) * 100 : null, mttr: c.length ? Math.round(c.reduce((s, v) => s + (v.remediatedAt!.getTime() - v.detectedAt.getTime()) / 86400000, 0) / c.length) : null, overdue: vs.filter((v) => OPEN.includes(v.status) && v.slaDueAt < now).length, reopened: vs.filter((v) => v.reopenedCount > 0).length, findingsOpen: fs.filter((f) => ["OPEN", "IN_PROGRESS"].includes(f.status)).length, tasksOpen: ts.filter((t) => t.status !== "DONE").length, tasksDone: ts.filter((t) => t.status === "DONE").length };
  }).filter((r) => r.vulnsClosed + r.findingsOpen + r.tasksOpen + r.tasksDone > 0);
  const deptCodes = [...new Set(snaps.map((s) => s.department!.code))];
  const periods = [...new Set(snaps.map((s) => s.period.toISOString().slice(0, 7)))];
  const trend = periods.map((p) => ({ month: p, ...Object.fromEntries(deptCodes.map((d) => [d, snaps.find((s) => s.department!.code === d && s.period.toISOString().startsWith(p))?.value ?? null])) }));
  return (
    <div className="space-y-3">
      <PageHeader title="Team Performance" description="Remediation throughput, SLA attainment and workload by team" />
      <Notice>Team metrics describe process performance, not individual performance ratings.</Notice>
      <StatGrid>
        <Stat label="Teams with remediation work" value={rows.length} />
        <Stat label="Vulnerabilities closed (all)" value={rows.reduce((s, r) => s + r.vulnsClosed, 0)} />
        <Stat label="Overdue (all teams)" value={rows.reduce((s, r) => s + r.overdue, 0)} tone="bad" />
        <Stat label="Open tasks" value={rows.reduce((s, r) => s + r.tasksOpen, 0)} />
        <Stat label="Tasks done" value={rows.reduce((s, r) => s + r.tasksDone, 0)} tone="ok" />
        <Stat label="Reopened vulnerabilities" value={rows.reduce((s, r) => s + r.reopened, 0)} tone="warn" />
      </StatGrid>
      <Card title="SLA attainment by team (monthly snapshots, %)"><LineViz data={trend} x="month" series={deptCodes.slice(0, 5).map((d) => ({ key: d, label: d }))} height={220} yDomain={[0, 100]} /></Card>
      <Card title="Teams"><DataTable exportName="team-performance" rows={rows} columns={[{ key: "team", label: "Team", type: "mono" }, { key: "name", label: "Department" }, { key: "vulnsClosed", label: "Vulns closed", type: "number" }, { key: "withinSla", label: "Within SLA", type: "pct" }, { key: "mttr", label: "MTTR (days)", type: "number" }, { key: "overdue", label: "Overdue", type: "number" }, { key: "reopened", label: "Reopened", type: "number" }, { key: "findingsOpen", label: "Open findings", type: "number" }, { key: "tasksOpen", label: "Open tasks", type: "number" }, { key: "tasksDone", label: "Done tasks", type: "number" }]} /></Card>
    </div>
  );
}
