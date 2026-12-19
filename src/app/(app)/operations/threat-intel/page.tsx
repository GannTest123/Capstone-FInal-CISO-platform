import { requirePage } from "@/server/guard";
import { prisma } from "@/server/db";
import { Card, PageHeader, Notice } from "@/components/ui/primitives";
import { DataTable } from "@/components/ui/data-table";

export default async function Threat() {
  await requirePage("threat:read");
  const [intel, det] = await Promise.all([prisma.threatIntel.findMany({ orderBy: { publishedAt: "desc" } }), prisma.detectionCoverage.findMany()]);
  const status = new Map(det.map((d) => [d.technique, d.status]));
  return (
    <div className="space-y-3">
      <PageHeader title="Threat Intelligence" description="Synthetic threat reports mapped to MITRE ATT&CK techniques and checked against detection coverage" />
      <Notice>Threat feeds are not connected in this environment (read-only adapter planned for Phase 5). Records here are synthetic.</Notice>
      <Card title="Reports">
        <DataTable exportName="threat-intel" rows={intel.map((t) => ({ title: t.title, source: t.source, severity: t.severity, actor: t.actor, techniques: t.techniques, gaps: t.techniques.filter((x) => status.get(x) !== "COVERED").join(", ") || "none", relevant: t.relevant, published: t.publishedAt.toISOString(), summary: t.summary }))}
          columns={[{ key: "title", label: "Title" }, { key: "source", label: "Source", filter: true }, { key: "severity", label: "Severity", type: "badge", filter: true }, { key: "actor", label: "Actor" }, { key: "techniques", label: "Techniques", type: "list" }, { key: "gaps", label: "Detection gaps" }, { key: "relevant", label: "Relevant", type: "bool" }, { key: "published", label: "Published", type: "date" }, { key: "summary", label: "Summary" }]} />
      </Card>
    </div>
  );
}
