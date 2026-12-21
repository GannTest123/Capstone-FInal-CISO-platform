import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePage } from "@/server/guard";
import { prisma } from "@/server/db";
import { Card, KV, PageHeader, Badge, Notice, input, label } from "@/components/ui/primitives";
import { ActionForm } from "@/components/ui/action-form";
import { decideAcceptance } from "@/app/actions/governance";
import { ACCEPTANCE_FLOW, canTransitionAcceptance } from "@/lib/rbac";
import { fmtDate, fmtDateTime, cn } from "@/lib/utils";

const PATH = ["SUBMITTED", "SECURITY_REVIEW", "RISK_REVIEW", "BUSINESS_APPROVAL", "APPROVED", "PERIODIC_REVIEW", "CLOSED"];

export default async function AcceptanceDetail({ params }: PageProps<"/governance/risk-acceptance/[code]">) {
  const user = await requirePage("acceptance:read");
  const { code } = await params;
  const a = await prisma.riskAcceptance.findUnique({ where: { code }, include: { risk: true, finding: true, requester: true, businessOwner: true } });
  if (!a) notFound();
  const steps = await prisma.approvalStep.findMany({ where: { entityType: "RISK_ACCEPTANCE", entityId: a.id }, include: { approver: { include: { role: true } } }, orderBy: { decidedAt: "asc" } });
  const step = ACCEPTANCE_FLOW[a.status];
  const check = step ? canTransitionAcceptance(user, a, "APPROVE") : { ok: false, reason: "This request is in a final state" };
  const idx = PATH.indexOf(a.status);
  return (
    <div className="space-y-3">
      <PageHeader title={`${a.code} · Risk acceptance`} description={a.risk ? `${a.risk.code} · ${a.risk.title}` : a.finding?.title} actions={<Badge value={a.status} />} />
      <div className="flex flex-wrap items-center gap-1 text-[12px]">
        {PATH.map((s, i) => <span key={s} className={cn("rounded border px-2 py-0.5", i < idx ? "border-ok/40 text-ok" : i === idx ? "border-accent bg-accent/10 font-semibold" : "text-muted")}>{s.replaceAll("_", " ")}</span>)}
        {["REJECTED", "EXPIRED"].includes(a.status) && <Badge value={a.status} />}
      </div>
      <Card title="Request">
        <KV cols={3} items={[["Requester", a.requester.name], ["Business owner (approver)", a.businessOwner.name], ["Expires", fmtDate(a.expiresAt)], ["Justification", a.justification], ["Compensating controls", a.compensatingControls], ["Risk", a.risk ? <Link key="r" className="text-accent" href={`/governance/risk-register/${a.risk.code}`}>{a.risk.code} (residual {a.risk.residualScore})</Link> : "—"]]} />
      </Card>
      <Card title="Decision">
        {step ? (
          check.ok ? (
            <ActionForm action={decideAcceptance} submit="Record decision">
              <input type="hidden" name="code" value={a.code} />
              <div className="grid gap-2 md:grid-cols-3">
                <div><label className={label} htmlFor="decision">Decision at {a.status.replaceAll("_", " ").toLowerCase()}</label><select id="decision" name="decision" className={input}><option value="APPROVE">{step.label}</option><option value="REJECT">Reject</option></select></div>
                <div className="md:col-span-2"><label className={label} htmlFor="comment">Comment (required to reject)</label><input id="comment" name="comment" className={input} /></div>
              </div>
            </ActionForm>
          ) : <Notice tone="warn">You cannot act on this stage: {check.reason}.</Notice>
        ) : <p className="text-[13px] text-muted">No further decisions: the request is {a.status.toLowerCase()}.</p>}
      </Card>
      <Card title="Approval trail">
        {steps.length === 0 ? <p className="text-[13px] text-muted">No decisions yet.</p> : (
          <ul className="text-[13px]">{steps.map((s) => <li key={s.id} className="border-t py-1 first:border-0">{fmtDateTime(s.decidedAt)} · <b>{s.stage.replaceAll("_", " ")}</b> · {s.decision} by {s.approver.name} ({s.approver.role.name}){s.comment ? ` · “${s.comment}”` : ""}</li>)}</ul>
        )}
      </Card>
    </div>
  );
}
