import { requirePage } from "@/server/guard";
import { prisma } from "@/server/db";
import { EngineeringView } from "@/server/views/engineering";
import { Card } from "@/components/ui/primitives";
import { DataTable } from "@/components/ui/data-table";

export default async function Page() {
  const user = await requirePage("engineering:read");
  const uses = await prisma.aiUseCase.findMany({ orderBy: [{ riskTier: "asc" }, { code: "asc" }] });
  return (
    <EngineeringView user={user} title="AI Governance and Inventory" description="AI workloads, AI use-case governance, guardrails and human oversight" assetTypes={["AI_WORKLOAD"]} capabilities={["AI_GOV", "MONITORING", "IDENTITY", "DLP"]} domains={["AI Security"]} attrCols={[{ key: "model", label: "Model" }]}>
      <Card title="AI use-case register" subtitle={`${uses.filter((u) => u.governanceStatus === "UNASSESSED").length} unassessed · ${uses.filter((u) => !u.guardrails).length} without guardrails`}>
        <DataTable exportName="ai-use-cases" rows={uses.map((u) => ({ ...u }))} columns={[
          { key: "code", label: "ID", type: "mono" }, { key: "name", label: "Use case" }, { key: "businessOwner", label: "Owner" }, { key: "model", label: "Model" },
          { key: "riskTier", label: "Risk tier", type: "badge", filter: true }, { key: "dataClassification", label: "Data", filter: true },
          { key: "governanceStatus", label: "Governance", type: "badge", filter: true }, { key: "guardrails", label: "Guardrails", type: "bool" }, { key: "humanOversight", label: "Human oversight", type: "bool" },
        ]} />
      </Card>
    </EngineeringView>
  );
}
