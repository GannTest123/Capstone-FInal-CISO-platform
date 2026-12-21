import { requirePage } from "@/server/guard";
import { prisma } from "@/server/db";
import { Card, PageHeader, Stat, StatGrid, Notice } from "@/components/ui/primitives";
import { DataTable } from "@/components/ui/data-table";

export default async function Testing() {
  await requirePage("testing:read");
  const tests = await prisma.securityTest.findMany({ orderBy: { performedAt: "desc" } });
  return (
    <div className="space-y-3">
      <PageHeader title="Offensive Security Assessments" description="Penetration tests, red team, VAPT, API testing and retests" />
      <Notice tone="warn">AI agents never execute security testing. This page tracks tests performed by authorised providers.</Notice>
      <StatGrid>
        <Stat label="Tests (12 months)" value={tests.length} />
        <Stat label="Retest pending" value={tests.filter((t) => t.status === "RETEST_PENDING").length} tone="warn" />
        <Stat label="In progress / planned" value={tests.filter((t) => ["IN_PROGRESS", "PLANNED"].includes(t.status)).length} />
        <Stat label="Findings raised" value={tests.reduce((s, t) => s + t.findingsCount, 0)} />
        <Stat label="Critical findings" value={tests.reduce((s, t) => s + t.criticalCount, 0)} tone="bad" />
        <Stat label="Providers" value={new Set(tests.map((t) => t.provider)).size} />
      </StatGrid>
      <Card title="Tests"><DataTable exportName="security-tests" rows={tests.map((t) => ({ ...t, performedAt: t.performedAt.toISOString() }))} columns={[{ key: "code", label: "ID", type: "mono" }, { key: "name", label: "Name" }, { key: "testType", label: "Type", filter: true }, { key: "target", label: "Target" }, { key: "provider", label: "Provider", filter: true }, { key: "performedAt", label: "Date", type: "date" }, { key: "status", label: "Status", type: "badge", filter: true }, { key: "findingsCount", label: "Findings", type: "number" }, { key: "criticalCount", label: "Critical", type: "number" }]} /></Card>
    </div>
  );
}
