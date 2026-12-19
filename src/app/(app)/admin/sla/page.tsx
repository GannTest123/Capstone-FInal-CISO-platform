import { requirePage } from "@/server/guard";
import { prisma } from "@/server/db";
import { Card, PageHeader, input, label } from "@/components/ui/primitives";
import { ActionForm } from "@/components/ui/action-form";
import { updateSla } from "@/app/actions/admin";
import { can } from "@/lib/rbac";

export default async function Sla() {
  const user = await requirePage("admin:read");
  const pols = await prisma.slaPolicy.findMany();
  const order = ["CRITICAL", "HIGH", "MEDIUM", "LOW"];
  const editable = can(user, "admin:write") || can(user, "vuln:write");
  return (
    <div className="space-y-3">
      <PageHeader title="SLA Configuration" description="Remediation SLA per severity. The demo default is 5 business days for critical findings." synthetic={false} />
      <div className="grid gap-3 lg:grid-cols-2">
        {pols.sort((a, b) => order.indexOf(a.severity) - order.indexOf(b.severity)).map((p) => (
          <Card key={p.id} title={`${p.severity}: ${p.days} ${p.calendar.toLowerCase()} days`}>
            {editable ? (
              <ActionForm action={updateSla}>
                <input type="hidden" name="severity" value={p.severity} />
                <div className="grid gap-2 md:grid-cols-3">
                  <div><label className={label} htmlFor={`d-${p.severity}`}>Days</label><input id={`d-${p.severity}`} name="days" type="number" min={1} max={365} defaultValue={p.days} className={input} /></div>
                  <div><label className={label} htmlFor={`c-${p.severity}`}>Calendar</label><select id={`c-${p.severity}`} name="calendar" defaultValue={p.calendar} className={input}><option>BUSINESS</option><option>CALENDAR</option></select></div>
                  <div><label className={label} htmlFor={`s-${p.severity}`}>SLA start event</label><select id={`s-${p.severity}`} name="startEvent" defaultValue={p.startEvent} className={input}><option>DETECTED</option><option>TRIAGED</option><option>ASSIGNED</option></select></div>
                </div>
                <div><label className={label} htmlFor={`p-${p.severity}`}>Approved pause conditions (one per line)</label><textarea id={`p-${p.severity}`} name="pauseConditions" defaultValue={p.pauseConditions.join("\n")} rows={2} className={input} /></div>
                <div><label className={label} htmlFor={`v-${p.severity}`}>Remediation validation rule</label><input id={`v-${p.severity}`} name="validationRule" defaultValue={p.validationRule} className={input} /></div>
                <label className="text-[12px]"><input type="checkbox" name="reopenResets" defaultChecked={p.reopenResets} className="mr-1" />Reopened findings restart the SLA clock</label>
                <p className="text-[11px] text-muted">Exceptions are handled through Risk Acceptance (status RISK_EXCEPTION pauses SLA tracking).</p>
              </ActionForm>
            ) : <p className="text-[12px]">{p.startEvent} · pauses: {p.pauseConditions.join("; ")} · {p.validationRule}</p>}
          </Card>
        ))}
      </div>
    </div>
  );
}
