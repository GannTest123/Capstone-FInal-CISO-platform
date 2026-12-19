import { requirePage } from "@/server/guard";
import { prisma } from "@/server/db";
import { Card, PageHeader, Stat, StatGrid } from "@/components/ui/primitives";
import { DataTable } from "@/components/ui/data-table";

export default async function Continuity() {
  await requirePage("compliance:read");
  const now = new Date();
  const plans = await prisma.bcpPlan.findMany({ include: { businessService: true }, orderBy: { rtoHours: "asc" } });
  return (
    <div className="space-y-3">
      <PageHeader title="Business Continuity" description="Recovery objectives and recovery testing per business service" />
      <StatGrid>
        <Stat label="Plans" value={plans.length} />
        <Stat label="Tested and passed" value={plans.filter((p) => p.testResult === "PASSED").length} tone="ok" />
        <Stat label="Failed / partial test" value={plans.filter((p) => ["FAILED", "PARTIAL"].includes(p.testResult)).length} tone="bad" />
        <Stat label="Never tested" value={plans.filter((p) => p.testResult === "NOT_TESTED").length} tone="warn" />
        <Stat label="Test overdue" value={plans.filter((p) => p.nextTestDue < now).length} tone="warn" />
        <Stat label="RTO ≤ 4 h" value={plans.filter((p) => p.rtoHours <= 4).length} />
      </StatGrid>
      <Card title="Plans"><DataTable exportName="bcp" rows={plans.map((p) => ({ code: p.code, service: p.businessService.name, criticality: p.businessService.criticality, rto: p.rtoHours, rpo: p.rpoHours, tested: p.lastTestedAt?.toISOString() ?? null, result: p.testResult, next: p.nextTestDue.toISOString(), due: p.nextTestDue < now ? "OVERDUE" : "CURRENT" }))}
        columns={[{ key: "code", label: "Plan", type: "mono" }, { key: "service", label: "Business service" }, { key: "criticality", label: "Crit.", type: "number" }, { key: "rto", label: "RTO (h)", type: "number" }, { key: "rpo", label: "RPO (h)", type: "number" }, { key: "tested", label: "Last test", type: "date" }, { key: "result", label: "Result", type: "badge", filter: true }, { key: "next", label: "Next test", type: "date" }, { key: "due", label: "Test due", type: "badge", filter: true }]} /></Card>
    </div>
  );
}
