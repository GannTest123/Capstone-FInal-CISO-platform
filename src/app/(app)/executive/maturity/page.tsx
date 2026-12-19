import { requirePage } from "@/server/guard";
import { prisma } from "@/server/db";
import { Card, PageHeader, Stat, StatGrid, Notice } from "@/components/ui/primitives";
import { DataTable } from "@/components/ui/data-table";
import { RadarViz, BarViz, LineViz } from "@/components/charts/charts";
import { latestMaturityByDomain, CSF_MAP } from "@/server/dashboard";

const SCALE = ["0 Absent", "1 Ad hoc", "2 Repeatable", "3 Defined", "4 Measured", "5 Continuously optimised"];

export default async function Maturity() {
  await requirePage("dashboard:read");
  const { latest, all } = await latestMaturityByDomain(prisma);
  const dept = await prisma.maturityAssessment.findMany({ where: { departmentId: { not: null } }, include: { department: true } });
  const rows = [...latest.values()];
  const known = rows.filter((r) => r.current !== null);
  const periods = [...new Set(all.map((r) => r.assessedAt.toISOString().slice(0, 7)))].sort();
  const history = periods.map((p) => { const rs = all.filter((r) => r.assessedAt.toISOString().startsWith(p) && r.current !== null); return { period: p, average: rs.length ? +(rs.reduce((s, r) => s + r.current!, 0) / rs.length).toFixed(2) : null }; });
  const csfOf = (d: string) => Object.entries(CSF_MAP).find(([, ds]) => ds.includes(d))?.[0] ?? "—";
  return (
    <div className="space-y-3">
      <PageHeader title="Security Maturity" description="Internal maturity scale by domain and department, with evidence and improvement plans" />
      <Notice>Scale: {SCALE.join(" · ")} · Unknown when evidence is insufficient. This is an internal scale; domains are mapped to NIST CSF 2.0 functions for orientation only and are not official NIST scores.</Notice>
      <StatGrid>
        <Stat label="Average current (known)" value={known.length ? (known.reduce((s, r) => s + r.current!, 0) / known.length).toFixed(2) : "—"} />
        <Stat label="Average target" value={(rows.reduce((s, r) => s + r.target, 0) / (rows.length || 1)).toFixed(2)} />
        <Stat label="Domains assessed" value={rows.length} />
        <Stat label="Unknown (insufficient evidence)" value={rows.length - known.length} tone="info" />
        <Stat label="Gap ≥ 2 levels" value={known.filter((r) => r.target - r.current! >= 2).length} tone="warn" />
        <Stat label="At or above target" value={known.filter((r) => r.current! >= r.target).length} tone="ok" />
      </StatGrid>
      <div className="grid gap-3 lg:grid-cols-3">
        <Card title="Current vs target by domain"><RadarViz data={rows.map((r) => ({ domain: r.domain.replace(" and ", " & "), current: r.current, target: r.target }))} x="domain" series={[{ key: "current", label: "Current" }, { key: "target", label: "Target" }]} height={300} /></Card>
        <Card title="Departmental comparison"><BarViz data={dept.map((d) => ({ dept: d.department!.code, current: d.current, target: d.target }))} x="dept" series={[{ key: "current", label: "Current" }, { key: "target", label: "Target" }]} height={300} /></Card>
        <Card title="Historical progress (average of known domains)"><LineViz data={history} x="period" series={[{ key: "average", label: "Average maturity" }]} height={300} yDomain={[0, 5]} /></Card>
      </div>
      <Card title="Domains">
        <DataTable exportName="maturity" rows={rows.map((r) => ({ domain: r.domain, csf: csfOf(r.domain), current: r.current === null ? "Unknown" : r.current, target: r.target, gap: r.current === null ? null : r.target - r.current, evidence: r.evidenceNote, improvement: r.improvement, owner: r.ownerName, targetDate: r.targetDate.toISOString(), assessed: r.assessedAt.toISOString() }))}
          columns={[{ key: "domain", label: "Domain" }, { key: "csf", label: "CSF function", filter: true }, { key: "current", label: "Current" }, { key: "target", label: "Target", type: "number" }, { key: "gap", label: "Gap", type: "number" }, { key: "evidence", label: "Supporting evidence" }, { key: "improvement", label: "Recommended improvement" }, { key: "owner", label: "Owner" }, { key: "targetDate", label: "Target date", type: "date" }, { key: "assessed", label: "Assessed", type: "date" }]} />
      </Card>
    </div>
  );
}
