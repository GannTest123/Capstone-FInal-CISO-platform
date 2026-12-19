import { daysFromNow } from "@/lib/utils";
import { requirePage } from "@/server/guard";
import { prisma } from "@/server/db";
import { Card, PageHeader, Stat, StatGrid, input, label, btn } from "@/components/ui/primitives";
import { DataTable } from "@/components/ui/data-table";
import { ActionForm } from "@/components/ui/action-form";
import { submitAcceptance, expireAcceptances } from "@/app/actions/governance";
import { can } from "@/lib/rbac";

const STAGES = ["SUBMITTED", "SECURITY_REVIEW", "RISK_REVIEW", "BUSINESS_APPROVAL", "APPROVED", "PERIODIC_REVIEW", "REJECTED", "EXPIRED", "CLOSED"];

export default async function Acceptances({ searchParams }: PageProps<"/governance/risk-acceptance">) {
  const user = await requirePage("acceptance:read");
  const sp = await searchParams;
  const now = new Date();
  const [accs, risks, owners] = await Promise.all([
    prisma.riskAcceptance.findMany({ include: { risk: true, finding: true, requester: true, businessOwner: true }, orderBy: { createdAt: "desc" } }),
    prisma.risk.findMany({ where: { status: { not: "CLOSED" } }, orderBy: { code: "asc" }, select: { code: true, title: true } }),
    prisma.user.findMany({ where: { active: true, role: { permissions: { has: "acceptance:business_approve" } } }, select: { email: true, name: true } }),
  ]);
  const pastExpiry = accs.filter((a) => ["APPROVED", "PERIODIC_REVIEW"].includes(a.status) && a.expiresAt < now);
  return (
    <div className="space-y-3">
      <PageHeader title="Risk Acceptance" description="Submitted → Security Review → Risk Review → Business Owner Approval → Approved/Rejected → Periodic Review → Expired/Closed. Nobody can approve their own request." />
      <StatGrid>
        {["SUBMITTED", "SECURITY_REVIEW", "RISK_REVIEW", "BUSINESS_APPROVAL", "APPROVED", "EXPIRED"].map((s) => <Stat key={s} label={s.replaceAll("_", " ").toLowerCase()} value={accs.filter((a) => a.status === s).length} tone={s === "EXPIRED" ? "bad" : undefined} />)}
      </StatGrid>
      <Card title="Requests" actions={can(user, "acceptance:risk_review") && pastExpiry.length > 0 ? (
        <form action={expireAcceptances}><button className={btn}>Mark {pastExpiry.length} past-expiry as expired</button></form>) : null}>
        <DataTable exportName="risk-acceptances" rows={accs.map((a) => ({ code: a.code, subject: a.risk ? `${a.risk.code} · ${a.risk.title}` : a.finding ? `${a.finding.code} · ${a.finding.title}` : null, status: a.status, requester: a.requester.name, owner: a.businessOwner.name, expires: a.expiresAt.toISOString(), pastExpiry: ["APPROVED", "PERIODIC_REVIEW"].includes(a.status) && a.expiresAt < now ? "OVERDUE" : null, _href: `/governance/risk-acceptance/${a.code}` }))}
          columns={[{ key: "code", label: "ID", type: "mono", link: "_href" }, { key: "subject", label: "Risk / finding" }, { key: "status", label: "Stage", type: "badge", filter: true }, { key: "requester", label: "Requester" }, { key: "owner", label: "Business owner" }, { key: "expires", label: "Expires", type: "date" }, { key: "pastExpiry", label: "Expiry", type: "badge" }]} initialFilters={{}} />
        <p className="mt-2 text-[11px] text-muted">Stages: {STAGES.join(" · ")}</p>
      </Card>
      {can(user, "acceptance:submit") && (
        <Card title="Request a risk acceptance">
          <div id="submit" />
          <ActionForm action={submitAcceptance} submit="Submit request">
            <div className="grid gap-2 md:grid-cols-3">
              <div><label className={label} htmlFor="riskCode">Risk</label><select id="riskCode" name="riskCode" defaultValue={typeof sp.risk === "string" ? sp.risk : undefined} className={input}>{risks.map((r) => <option key={r.code} value={r.code}>{r.code} · {r.title}</option>)}</select></div>
              <div><label className={label} htmlFor="businessOwnerEmail">Business owner (approver)</label><select id="businessOwnerEmail" name="businessOwnerEmail" className={input}>{owners.map((o) => <option key={o.email} value={o.email}>{o.name}</option>)}</select></div>
              <div><label className={label} htmlFor="expiresAt">Expires (max 12 months)</label><input id="expiresAt" name="expiresAt" type="date" required className={input} defaultValue={daysFromNow(180).toISOString().slice(0, 10)} /></div>
            </div>
            <div><label className={label} htmlFor="justification">Documented justification (min 20 chars)</label><textarea id="justification" name="justification" required minLength={20} rows={3} className={input} /></div>
            <div><label className={label} htmlFor="compensatingControls">Compensating controls</label><textarea id="compensatingControls" name="compensatingControls" required minLength={10} rows={2} className={input} /></div>
          </ActionForm>
        </Card>
      )}
    </div>
  );
}
