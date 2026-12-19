import { requirePage } from "@/server/guard";
import { prisma } from "@/server/db";
import { Card, PageHeader, Stat, StatGrid } from "@/components/ui/primitives";
import { DataTable } from "@/components/ui/data-table";
import { BarViz } from "@/components/charts/charts";

export default async function Detection() {
  await requirePage("detection:read");
  const det = await prisma.detectionCoverage.findMany({ orderBy: { technique: "asc" } });
  const tactics = [...new Set(det.map((d) => d.tactic))].map((t) => ({ tactic: t, covered: det.filter((d) => d.tactic === t && d.status === "COVERED").length, partial: det.filter((d) => d.tactic === t && d.status === "PARTIAL").length, missing: det.filter((d) => d.tactic === t && d.status === "NOT_COVERED").length }));
  return (
    <div className="space-y-3">
      <PageHeader title="Detection Coverage" description="Detection rules mapped to MITRE ATT&CK techniques (a sample of priority techniques, synthetic)" />
      <StatGrid>
        <Stat label="Techniques tracked" value={det.length} />
        <Stat label="Covered" value={det.filter((d) => d.status === "COVERED").length} tone="ok" />
        <Stat label="Partial" value={det.filter((d) => d.status === "PARTIAL").length} tone="warn" />
        <Stat label="Not covered" value={det.filter((d) => d.status === "NOT_COVERED").length} tone="bad" />
        <Stat label="Detection rules" value={det.reduce((s, d) => s + d.ruleCount, 0)} />
        <Stat label="Data sources" value={new Set(det.map((d) => d.dataSource)).size} />
      </StatGrid>
      <Card title="Coverage by tactic"><BarViz data={tactics} x="tactic" layout="vertical" height={300} series={[{ key: "covered", label: "Covered", color: "var(--ok)", stack: "a" }, { key: "partial", label: "Partial", color: "var(--warn)", stack: "a" }, { key: "missing", label: "Not covered", color: "var(--bad)", stack: "a" }]} /></Card>
      <Card title="Techniques"><DataTable exportName="detection-coverage" rows={det.map((d) => ({ ...d }))} columns={[{ key: "technique", label: "Technique", type: "mono" }, { key: "name", label: "Name" }, { key: "tactic", label: "Tactic", filter: true }, { key: "status", label: "Status", type: "badge", filter: true }, { key: "ruleCount", label: "Rules", type: "number" }, { key: "dataSource", label: "Data source", filter: true }]} /></Card>
    </div>
  );
}
