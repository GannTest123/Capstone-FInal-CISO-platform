import { daysFromNow } from "@/lib/utils";
import { requirePage } from "@/server/guard";
import { prisma } from "@/server/db";
import { Card, PageHeader, Stat, StatGrid, input, label } from "@/components/ui/primitives";
import { DataTable } from "@/components/ui/data-table";
import { ActionForm } from "@/components/ui/action-form";
import { reviewPolicy } from "@/app/actions/governance";
import { can } from "@/lib/rbac";

export default async function Policies() {
  const user = await requirePage("policy:read");
  const now = new Date();
  const ps = await prisma.policy.findMany({ orderBy: { code: "asc" } });
  return (
    <div className="space-y-3">
      <PageHeader title="Policy Management" description="Policies, review cycle and exceptions" />
      <StatGrid>
        <Stat label="Policies" value={ps.length} />
        <Stat label="Approved" value={ps.filter((p) => p.status === "APPROVED").length} tone="ok" />
        <Stat label="Review overdue" value={ps.filter((p) => p.nextReviewAt < now).length} tone="bad" />
        <Stat label="Under review / draft" value={ps.filter((p) => ["UNDER_REVIEW", "DRAFT"].includes(p.status)).length} tone="warn" />
        <Stat label="Expired" value={ps.filter((p) => p.status === "EXPIRED").length} />
        <Stat label="Open exceptions" value={ps.reduce((s, p) => s + p.exceptions, 0)} />
      </StatGrid>
      <Card title="Policies"><DataTable exportName="policies" rows={ps.map((p) => ({ ...p, approvedAt: p.approvedAt?.toISOString() ?? null, nextReviewAt: p.nextReviewAt.toISOString(), reviewState: p.nextReviewAt < now ? "OVERDUE" : "CURRENT" }))} columns={[{ key: "code", label: "ID", type: "mono" }, { key: "title", label: "Policy" }, { key: "version", label: "Version" }, { key: "ownerName", label: "Owner" }, { key: "status", label: "Status", type: "badge", filter: true }, { key: "approvedAt", label: "Approved", type: "date" }, { key: "nextReviewAt", label: "Next review", type: "date" }, { key: "reviewState", label: "Review", type: "badge", filter: true }, { key: "exceptions", label: "Exceptions", type: "number" }]} /></Card>
      {can(user, "policy:write") && (
        <Card title="Record a policy review">
          <ActionForm action={reviewPolicy}>
            <div className="grid gap-2 md:grid-cols-3">
              <div><label className={label} htmlFor="code">Policy</label><select id="code" name="code" className={input}>{ps.map((p) => <option key={p.code} value={p.code}>{p.code} · {p.title}</option>)}</select></div>
              <div><label className={label} htmlFor="status">Status</label><select id="status" name="status" className={input}>{["APPROVED", "UNDER_REVIEW", "DRAFT"].map((s) => <option key={s}>{s}</option>)}</select></div>
              <div><label className={label} htmlFor="nextReviewAt">Next review</label><input id="nextReviewAt" name="nextReviewAt" type="date" required className={input} defaultValue={daysFromNow(365).toISOString().slice(0, 10)} /></div>
            </div>
          </ActionForm>
        </Card>
      )}
    </div>
  );
}
