import { requirePage } from "@/server/guard";
import { prisma } from "@/server/db";
import { Card, PageHeader, Stat, StatGrid, input, label } from "@/components/ui/primitives";
import { DataTable } from "@/components/ui/data-table";
import { BarViz } from "@/components/charts/charts";
import { ActionForm } from "@/components/ui/action-form";
import { updateAuditFinding } from "@/app/actions/governance";
import { can, departmentScope } from "@/lib/rbac";

export default async function Audit() {
  const user = await requirePage("audit:read");
  const now = new Date();
  const fs = await prisma.auditFinding.findMany({ where: departmentScope(user), include: { department: true }, orderBy: { dueDate: "asc" } });
  const open = fs.filter((f) => f.status !== "CLOSED");
  const types = [...new Set(fs.map((f) => f.auditorType))].map((t) => ({ type: t.replaceAll("_", " "), open: open.filter((f) => f.auditorType === t).length, closed: fs.filter((f) => f.auditorType === t && f.status === "CLOSED").length }));
  return (
    <div className="space-y-3">
      <PageHeader title="Audit Management" description="Internal, external and BSP examination findings" />
      <StatGrid>
        <Stat label="Open" value={open.length} />
        <Stat label="Overdue" value={open.filter((f) => f.dueDate < now).length} tone="bad" />
        <Stat label="BSP examination (open)" value={open.filter((f) => f.auditorType === "BSP_EXAMINATION").length} tone="warn" />
        <Stat label="Repeat findings" value={fs.filter((f) => f.repeatFinding).length} />
        <Stat label="Pending validation" value={fs.filter((f) => f.status === "PENDING_VALIDATION").length} />
        <Stat label="Closed" value={fs.filter((f) => f.status === "CLOSED").length} tone="ok" />
      </StatGrid>
      <Card title="Findings by source"><BarViz data={types} x="type" series={[{ key: "open", label: "Open", stack: "a" }, { key: "closed", label: "Closed", stack: "a" }]} height={180} /></Card>
      <Card title="Audit findings">
        <DataTable exportName="audit-findings" rows={fs.map((f) => ({ code: f.code, title: f.title, audit: f.auditName, type: f.auditorType, severity: f.severity, status: f.status !== "CLOSED" && f.dueDate < now ? "OVERDUE" : f.status, owner: f.ownerName, dept: f.department.code, due: f.dueDate.toISOString(), ref: f.regulatoryRef, repeat: f.repeatFinding }))}
          columns={[{ key: "code", label: "ID", type: "mono" }, { key: "title", label: "Finding" }, { key: "audit", label: "Audit" }, { key: "type", label: "Source", filter: true }, { key: "severity", label: "Severity", type: "badge", filter: true }, { key: "status", label: "Status", type: "badge", filter: true }, { key: "owner", label: "Owner" }, { key: "dept", label: "Dept", filter: true }, { key: "due", label: "Due", type: "date" }, { key: "ref", label: "Regulatory ref" }, { key: "repeat", label: "Repeat", type: "bool" }]} />
      </Card>
      {can(user, "audit:write") && (
        <Card title="Update a finding">
          <ActionForm action={updateAuditFinding}>
            <div className="grid gap-2 md:grid-cols-2">
              <div><label className={label} htmlFor="code">Finding</label><select id="code" name="code" className={input}>{open.map((f) => <option key={f.code} value={f.code}>{f.code} · {f.title}</option>)}</select></div>
              <div><label className={label} htmlFor="status">Status</label><select id="status" name="status" className={input}>{["OPEN", "IN_PROGRESS", "PENDING_VALIDATION", "CLOSED"].map((s) => <option key={s}>{s}</option>)}</select></div>
            </div>
          </ActionForm>
        </Card>
      )}
    </div>
  );
}
