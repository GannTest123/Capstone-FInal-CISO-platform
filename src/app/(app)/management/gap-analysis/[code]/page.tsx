import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePage } from "@/server/guard";
import { prisma } from "@/server/db";
import { Card, KV, PageHeader, Badge, Notice, input, label } from "@/components/ui/primitives";
import { ActionForm } from "@/components/ui/action-form";
import { updateFinding, createTask } from "@/app/actions/findings";
import { can } from "@/lib/rbac";
import { fmtDate } from "@/lib/utils";

export default async function FindingDetail({ params }: PageProps<"/management/gap-analysis/[code]">) {
  const user = await requirePage("finding:read");
  const { code } = await params;
  const f = await prisma.finding.findUnique({ where: { code }, include: { businessService: true, riskOwner: true, technicalOwner: true, assets: { include: { asset: true } }, evidence: { include: { evidence: true } }, tasks: { include: { assignee: true } }, acceptances: true } });
  if (!f) notFound();
  const users = can(user, "finding:write") ? await prisma.user.findMany({ where: { active: true }, select: { email: true, name: true }, orderBy: { name: "asc" } }) : [];
  return (
    <div className="space-y-3">
      <PageHeader title={`${f.code} · ${f.title}`} description={f.description} actions={<><Badge value={f.severity} /><Badge value={f.verification} /><Badge value={f.status} /></>} />
      {f.verification === "EVIDENCE_GAP" && <Notice tone="info">This is an evidence gap: the control may exist, but there is no evidence to verify it. Validation requirement: {f.validation}</Notice>}
      <Card title="Finding">
        <KV cols={4} items={[
          ["Unique ID", f.code], ["Security domain", f.domain], ["Classification", <Badge key="c" value={f.classification} />], ["Severity", f.severity],
          ["Business service", f.businessService ? <Link key="s" className="text-accent" href={`/management/gap-analysis?service=${f.businessService.code}`}>{f.businessService.name}</Link> : null], ["Business impact", f.businessImpact], ["Risk owner", f.riskOwner?.name], ["Technical owner", f.technicalOwner?.name],
          ["Regulatory mapping", f.regulatoryRefs.join("; ")], ["Recommendation", f.recommendation], ["Estimated effort", `${f.effortDays} person-days`], ["Due date", fmtDate(f.dueDate)],
          ["Status", f.status], ["Validation requirements", f.validation], ["Source", f.source], ["Last updated", fmtDate(f.updatedAt)],
        ]} />
      </Card>
      <div className="grid gap-3 lg:grid-cols-3">
        <Card title={`Affected assets (${f.assets.length})`}>
          <ul className="max-h-60 overflow-y-auto text-[13px]">{f.assets.map((a) => <li key={a.assetId} className="border-t py-1 first:border-0"><Link className="font-mono text-[12px] text-accent" href={`/management/coverage-matrix?asset=${a.asset.code}`}>{a.asset.code}</Link> {a.asset.name}</li>)}</ul>
        </Card>
        <Card title={`Evidence (${f.evidence.length})`}>
          {f.evidence.length === 0 ? <p className="text-[13px] text-muted">No evidence attached.</p> : <ul className="text-[13px]">{f.evidence.map((e) => <li key={e.evidenceId} className="border-t py-1 first:border-0"><span className="font-mono text-[12px]">{e.evidence.code}</span> {e.evidence.title} · {e.evidence.verified ? "verified" : "unverified"}{e.evidence.expiresAt && e.evidence.expiresAt < new Date() ? " · expired" : ""}</li>)}</ul>}
        </Card>
        <Card title={`Remediation tasks (${f.tasks.length})`}>
          {f.tasks.length === 0 ? <p className="text-[13px] text-muted">No tasks yet.</p> : <ul className="text-[13px]">{f.tasks.map((t) => <li key={t.id} className="border-t py-1 first:border-0"><span className="font-mono text-[12px]">{t.code}</span> {t.title} · <Badge value={t.status} /> · {t.assignee?.name ?? "unassigned"} · due {fmtDate(t.dueDate)}{t.createdByAgent ? " · from AI" : ""}</li>)}</ul>}
        </Card>
      </div>
      {can(user, "finding:write") && (
        <div className="grid gap-3 lg:grid-cols-2">
          <Card title="Update finding" subtitle="Closing requires validation first">
            <ActionForm action={updateFinding}>
              <input type="hidden" name="code" value={f.code} />
              <div className="grid gap-2 md:grid-cols-2">
                <div><label className={label} htmlFor="status">Status</label><select id="status" name="status" defaultValue={f.status} className={input}>{["OPEN", "IN_PROGRESS", "REMEDIATED", "VALIDATED", "CLOSED"].map((s) => <option key={s}>{s}</option>)}</select></div>
                <div><label className={label} htmlFor="verification">Verification</label><select id="verification" name="verification" defaultValue={f.verification} className={input}><option>VERIFIED</option><option>EVIDENCE_GAP</option></select></div>
              </div>
            </ActionForm>
          </Card>
          <Card title="Create remediation task">
            <ActionForm action={createTask} submit="Create task">
              <input type="hidden" name="sourceType" value="FINDING" /><input type="hidden" name="sourceRef" value={f.code} />
              <div><label className={label} htmlFor="title">Task</label><input id="title" name="title" required defaultValue={f.recommendation.slice(0, 180)} className={input} /></div>
              <div className="grid gap-2 md:grid-cols-2">
                <div><label className={label} htmlFor="assigneeEmail">Assignee</label><select id="assigneeEmail" name="assigneeEmail" className={input}><option value="">Unassigned</option>{users.map((u) => <option key={u.email} value={u.email}>{u.name}</option>)}</select></div>
                <div><label className={label} htmlFor="dueDate">Due</label><input id="dueDate" name="dueDate" type="date" required defaultValue={fmtDate(f.dueDate)} className={input} /></div>
              </div>
            </ActionForm>
          </Card>
        </div>
      )}
    </div>
  );
}
