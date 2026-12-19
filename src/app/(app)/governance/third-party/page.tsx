import { daysFromNow } from "@/lib/utils";
import { requirePage } from "@/server/guard";
import { prisma } from "@/server/db";
import { Card, PageHeader, Stat, StatGrid, input, label } from "@/components/ui/primitives";
import { DataTable } from "@/components/ui/data-table";
import { ActionForm } from "@/components/ui/action-form";
import { recordVendorAssessment } from "@/app/actions/governance";
import { can } from "@/lib/rbac";

export default async function ThirdParty() {
  const user = await requirePage("vendor:read");
  const now = new Date();
  const vs = await prisma.vendor.findMany({ include: { contracts: true, products: true }, orderBy: [{ tier: "asc" }, { name: "asc" }] });
  return (
    <div className="space-y-3">
      <PageHeader title="Third-Party Risk" description="Vendor tiering, data access, assessments, contracts and outsourcing notification" />
      <StatGrid>
        <Stat label="Vendors" value={vs.length} />
        <Stat label="Tier 1 (critical)" value={vs.filter((v) => v.tier === 1).length} />
        <Stat label="Assessments overdue" value={vs.filter((v) => v.assessmentStatus === "OVERDUE" || v.nextAssessmentDue < now).length} tone="bad" />
        <Stat label="Customer PII / financial access" value={vs.filter((v) => ["CUSTOMER_PII", "FINANCIAL"].includes(v.dataAccess)).length} tone="warn" />
        <Stat label="No right-to-audit clause" value={vs.filter((v) => v.contracts.some((c) => !c.rightToAudit)).length} />
        <Stat label="Outsourcing not notified" value={vs.filter((v) => v.tier === 1 && !v.outsourcingNotified).length} tone="warn" sub="tier-1 vendors" />
      </StatGrid>
      <Card title="Vendors"><DataTable exportName="vendors" rows={vs.map((v) => ({ code: v.code, name: v.name, category: v.category, tier: v.tier, dataAccess: v.dataAccess, status: v.nextAssessmentDue < now && v.assessmentStatus !== "OVERDUE" ? "OVERDUE" : v.assessmentStatus, last: v.lastAssessedAt?.toISOString() ?? null, next: v.nextAssessmentDue.toISOString(), contracts: v.contracts.length, value: v.contracts.reduce((s, c) => s + Number(c.valuePhp), 0), rta: v.contracts.every((c) => c.rightToAudit), notified: v.outsourcingNotified, products: v.products.map((p) => p.name) }))}
        columns={[{ key: "code", label: "ID", type: "mono" }, { key: "name", label: "Vendor" }, { key: "category", label: "Category", filter: true }, { key: "tier", label: "Tier", filter: true }, { key: "dataAccess", label: "Data access", type: "badge", filter: true }, { key: "status", label: "Assessment", type: "badge", filter: true }, { key: "last", label: "Last assessed", type: "date" }, { key: "next", label: "Next due", type: "date" }, { key: "value", label: "Contract value", type: "php" }, { key: "rta", label: "Right to audit", type: "bool" }, { key: "notified", label: "Outsourcing notified", type: "bool" }, { key: "products", label: "Security products", type: "list" }]} /></Card>
      {can(user, "vendor:write") && (
        <Card title="Record a completed vendor assessment">
          <ActionForm action={recordVendorAssessment}>
            <div className="grid gap-2 md:grid-cols-2">
              <div><label className={label} htmlFor="code">Vendor</label><select id="code" name="code" className={input}>{vs.map((v) => <option key={v.code} value={v.code}>{v.code} · {v.name} ({v.assessmentStatus})</option>)}</select></div>
              <div><label className={label} htmlFor="nextDue">Next assessment due</label><input id="nextDue" name="nextDue" type="date" required className={input} defaultValue={daysFromNow(365).toISOString().slice(0, 10)} /></div>
            </div>
          </ActionForm>
        </Card>
      )}
    </div>
  );
}
