import Link from "next/link";
import { requirePage } from "@/server/guard";
import { prisma } from "@/server/db";
import { Card, PageHeader, Stat, StatGrid } from "@/components/ui/primitives";
import { DataTable } from "@/components/ui/data-table";

export default async function Privacy() {
  await requirePage("privacy:read");
  const [acts, dpaObl, incidents] = await Promise.all([
    prisma.dataProcessingActivity.findMany({ orderBy: { code: "asc" } }),
    prisma.regulatoryObligation.findMany({ where: { source: { contains: "10173" } } }),
    prisma.incident.findMany({ where: { category: { in: ["Data loss", "Account takeover"] } } }),
  ]);
  return (
    <div className="space-y-3">
      <PageHeader title="Data Privacy" description="Records of processing, PIAs and Data Privacy Act (RA 10173) obligations"
        actions={<Link href={`/intelligence/agents/DATA_PRIVACY?q=${encodeURIComponent("Which processing activities have overdue privacy impact assessments, and what does RA 10173 require for sensitive personal information?")}`} className="rounded border border-ai/40 px-2 py-1 text-[13px] text-ai hover:bg-ai/10">Ask the Data Privacy agent</Link>} />
      <StatGrid>
        <Stat label="Processing activities" value={acts.length} />
        <Stat label="With sensitive PI" value={acts.filter((a) => a.sensitivePI).length} tone="warn" />
        <Stat label="PIA due / not started" value={acts.filter((a) => a.piaStatus !== "COMPLETED").length} tone="bad" />
        <Stat label="Third-party sharing" value={acts.filter((a) => a.thirdPartySharing).length} />
        <Stat label="RA 10173 obligations compliant" value={`${dpaObl.filter((o) => o.status === "COMPLIANT").length}/${dpaObl.length}`} href="/governance/compliance?source=RA%2010173" />
        <Stat label="Privacy-relevant incidents" value={incidents.length} href="/operations/incidents" />
      </StatGrid>
      <Card title="Record of processing activities"><DataTable exportName="processing-activities" rows={acts.map((a) => ({ ...a }))} columns={[{ key: "code", label: "ID", type: "mono" }, { key: "name", label: "Activity" }, { key: "dataCategories", label: "Data categories", type: "list" }, { key: "sensitivePI", label: "Sensitive PI", type: "bool" }, { key: "lawfulBasis", label: "Lawful basis", filter: true }, { key: "piaStatus", label: "PIA", type: "badge", filter: true }, { key: "retention", label: "Retention" }, { key: "thirdPartySharing", label: "3rd-party sharing", type: "bool" }, { key: "ownerName", label: "Owner" }]} /></Card>
    </div>
  );
}
