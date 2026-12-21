import { notFound } from "next/navigation";
import { requirePage } from "@/server/guard";
import { prisma } from "@/server/db";
import { Card, KV, PageHeader, Badge, input, label } from "@/components/ui/primitives";
import { ActionForm } from "@/components/ui/action-form";
import { updateVuln } from "@/app/actions/vulns";
import { can, departmentScope } from "@/lib/rbac";
import { fmtDate, fmtDateTime } from "@/lib/utils";

const NEXT: Record<string, string[]> = { OPEN: ["IN_PROGRESS", "RISK_EXCEPTION"], IN_PROGRESS: ["REMEDIATED", "RISK_EXCEPTION"], REMEDIATED: ["VERIFIED", "REOPENED"], VERIFIED: ["REOPENED"], REOPENED: ["IN_PROGRESS"], RISK_EXCEPTION: ["OPEN"] };

export default async function Vuln({ params }: PageProps<"/operations/vulnerabilities/[code]">) {
  const user = await requirePage("vuln:read");
  const { code } = await params;
  const v = await prisma.vulnerability.findFirst({ where: { code, ...departmentScope(user) }, include: { asset: { include: { businessService: true } }, department: true } });
  if (!v) notFound();
  const [pol, logs, similar] = await Promise.all([
    prisma.slaPolicy.findUnique({ where: { severity: v.severity } }),
    prisma.auditLog.findMany({ where: { entityType: "Vulnerability", entityId: v.id }, include: { actor: true }, orderBy: { createdAt: "desc" } }),
    v.recurrenceKey ? prisma.vulnerability.count({ where: { recurrenceKey: v.recurrenceKey } }) : 0,
  ]);
  const overdue = ["OPEN", "IN_PROGRESS", "REOPENED"].includes(v.status) && v.slaDueAt < new Date();
  return (
    <div className="space-y-3">
      <PageHeader title={`${v.code} · ${v.title}`} description={`${v.asset.name} (${v.asset.code}) · ${v.asset.businessService?.name ?? "no service"}`} actions={<><Badge value={v.severity} /><Badge value={v.status} />{overdue && <Badge value="OVERDUE" />}</>} />
      <Card title="Details">
        <KV cols={4} items={[
          ["CVE", v.cve], ["CVSS", v.cvss], ["EPSS", v.epss], ["Known exploited (KEV)", v.kev ? "Yes" : "No"],
          ["Priority score", `${v.priorityScore} / 100`], ["Asset criticality", v.asset.criticality], ["Internet-facing", v.asset.internetFacing ? "Yes" : "No"], ["Remediating team", v.department.name],
          ["Detected", fmtDate(v.detectedAt)], ["SLA due", fmtDate(v.slaDueAt)], ["Remediated", fmtDate(v.remediatedAt)], ["Verified", fmtDate(v.verifiedAt)],
          ["Jira", v.jiraKey], ["Root cause", v.rootCause?.replaceAll("_", " ")], ["Reopened", `${v.reopenedCount}×`], ["Recurrence", v.recurrenceKey ? `${v.recurrenceKey} (${similar} records)` : null],
          ["SLA policy", pol ? `${pol.days} ${pol.calendar.toLowerCase()} days from ${pol.startEvent.toLowerCase()}` : null], ["Pause conditions", pol?.pauseConditions.join("; ")], ["Validation rule", pol?.validationRule], ["Source", v.source],
        ]} />
      </Card>
      {can(user, "vuln:write") && (
        <Card title="Update remediation">
          <ActionForm action={updateVuln}>
            <input type="hidden" name="code" value={v.code} />
            <div className="grid gap-2 md:grid-cols-3">
              <div><label className={label} htmlFor="status">Status</label>
                <select id="status" name="status" defaultValue={v.status} className={input}><option value={v.status}>{v.status} (current)</option>{(NEXT[v.status] ?? []).map((s) => <option key={s}>{s}</option>)}</select></div>
              <div><label className={label} htmlFor="jiraKey">Jira ticket</label><input id="jiraKey" name="jiraKey" defaultValue={v.jiraKey ?? ""} className={input} placeholder="SEC-1234" /></div>
              <div><label className={label} htmlFor="rootCause">Root cause</label>
                <select id="rootCause" name="rootCause" defaultValue={v.rootCause ?? ""} className={input}><option value="">—</option>{["CHANGE_FREEZE", "VENDOR_PATCH_UNAVAILABLE", "OWNER_UNCLEAR", "TICKET_ROUTING_DELAY", "TESTING_BACKLOG", "LEGACY_SYSTEM"].map((r) => <option key={r}>{r}</option>)}</select></div>
            </div>
            <p className="text-[12px] text-muted">RISK_EXCEPTION needs an approved risk acceptance (Governance → Risk Acceptance). Verification must be done by someone other than the remediator.</p>
          </ActionForm>
        </Card>
      )}
      <Card title="History">
        {logs.length === 0 ? <p className="text-[13px] text-muted">No changes recorded since seeding.</p> : (
          <ul className="text-[13px]">{logs.map((l) => <li key={l.id} className="border-t py-1 first:border-0">{fmtDateTime(l.createdAt)} · {l.actor?.name ?? "system"} · {l.action} · <span className="font-mono text-[12px]">{JSON.stringify(l.detail)}</span></li>)}</ul>
        )}
      </Card>
    </div>
  );
}
