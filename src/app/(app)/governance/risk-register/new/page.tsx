import { daysFromNow } from "@/lib/utils";
import { requirePage } from "@/server/guard";
import { Card, PageHeader } from "@/components/ui/primitives";
import { RiskForm } from "@/components/forms/risk-form";
import { riskLookups } from "@/server/views/risk-lookups";

export default async function NewRisk() {
  const user = await requirePage("risk:write");
  const l = await riskLookups();
  const review = daysFromNow(90).toISOString().slice(0, 10);
  return (
    <div className="space-y-3">
      <PageHeader title="New risk" />
      <Card><RiskForm r={{ ownerEmail: user.email, departmentCode: user.departmentCode, reviewDate: review }} {...l} /></Card>
    </div>
  );
}
