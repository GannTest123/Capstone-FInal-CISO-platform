import Link from "next/link";
import { requirePage } from "@/server/guard";
import { prisma } from "@/server/db";
import { Card, PageHeader, Stat, StatGrid, input, label } from "@/components/ui/primitives";
import { DataTable } from "@/components/ui/data-table";
import { ActionForm } from "@/components/ui/action-form";
import { createIncident, advanceIncident } from "@/app/actions/incidents";
import { can } from "@/lib/rbac";

export default async function Incidents({ searchParams }: PageProps<"/operations/incidents">) {
  const sp = await searchParams;
  const sev = typeof sp.severity === "string" ? sp.severity : null;
  const user = await requirePage("incident:read");
  const [incs, services] = await Promise.all([
    prisma.incident.findMany({ include: { businessService: true }, orderBy: { detectedAt: "desc" } }),
    prisma.businessService.findMany({ orderBy: { name: "asc" } }),
  ]);
  const hours = (a: Date, b: Date | null) => (b ? (b.getTime() - a.getTime()) / 3600000 : null);
  const contained = incs.filter((i) => i.containedAt);
  const mttc = contained.length ? contained.reduce((s, i) => s + hours(i.detectedAt, i.containedAt)!, 0) / contained.length : null;
  const openOnes = incs.filter((i) => i.status !== "CLOSED");
  return (
    <div className="space-y-3">
      <PageHeader title="Incident Management" description="Incidents, containment and BSP reportability (major cyber incidents are reportable under MORB; check the knowledge base for the current timelines)." />
      <StatGrid>
        <Stat label="Open (not closed)" value={openOnes.length} />
        <Stat label="SEV1/SEV2 open" value={openOnes.filter((i) => ["SEV1", "SEV2"].includes(i.severity)).length} tone="bad" />
        <Stat label="Mean time to contain" value={mttc === null ? "—" : `${mttc.toFixed(1)} h`} />
        <Stat label="BSP-reportable" value={incs.filter((i) => i.reportableToBsp).length} tone="warn" />
        <Stat label="Total (all time)" value={incs.length} />
        <Stat label="Categories" value={new Set(incs.map((i) => i.category)).size} />
      </StatGrid>
      <Card title={`Incidents${sev ? ` · ${sev} only` : ""}`} actions={sev ? <Link className="text-[13px] text-accent" href="/operations/incidents">Clear filter</Link> : null}>
        <DataTable exportName="incidents" rows={incs.filter((i) => !sev || i.severity === sev).map((i) => ({ code: i.code, title: i.title, category: i.category, severity: i.severity, status: i.status, service: i.businessService?.name ?? null, lead: i.lead, detected: i.detectedAt.toISOString(), ttc: hours(i.detectedAt, i.containedAt)?.toFixed(1) ?? null, bsp: i.reportableToBsp, summary: i.summary }))}
          columns={[{ key: "code", label: "ID", type: "mono" }, { key: "title", label: "Title" }, { key: "category", label: "Category", filter: true }, { key: "severity", label: "Severity", type: "badge", filter: true }, { key: "status", label: "Status", type: "badge", filter: true }, { key: "service", label: "Service", filter: true }, { key: "lead", label: "Lead" }, { key: "detected", label: "Detected", type: "date" }, { key: "ttc", label: "Hours to contain" }, { key: "bsp", label: "BSP reportable", type: "bool" }]} />
      </Card>
      {can(user, "incident:write") && (
        <div className="grid gap-3 lg:grid-cols-2">
          <Card title="Log an incident">
            <ActionForm action={createIncident} submit="Create incident">
              <div className="grid gap-2 md:grid-cols-2">
                <div><label className={label} htmlFor="title">Title</label><input id="title" name="title" required minLength={5} className={input} /></div>
                <div><label className={label} htmlFor="category">Category</label><select id="category" name="category" className={input}>{["Phishing", "Malware", "Account takeover", "DDoS", "Cloud", "Data loss", "Insider", "Third-party"].map((c) => <option key={c}>{c}</option>)}</select></div>
                <div><label className={label} htmlFor="severity">Severity</label><select id="severity" name="severity" className={input}>{["CRITICAL", "HIGH", "MEDIUM", "LOW"].map((c) => <option key={c}>{c}</option>)}</select></div>
                <div><label className={label} htmlFor="serviceCode">Business service</label><select id="serviceCode" name="serviceCode" className={input}><option value="">—</option>{services.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}</select></div>
                <div><label className={label} htmlFor="lead">Incident lead</label><input id="lead" name="lead" required defaultValue={user.name} className={input} /></div>
                <label className="flex items-center gap-2 pt-4 text-[13px]"><input type="checkbox" name="reportableToBsp" />Potentially reportable to BSP</label>
              </div>
              <div><label className={label} htmlFor="summary">Summary</label><textarea id="summary" name="summary" required rows={3} className={input} /></div>
            </ActionForm>
          </Card>
          <Card title="Advance an incident" subtitle="OPEN → CONTAINED → RESOLVED → CLOSED; timestamps are recorded">
            <ActionForm action={advanceIncident} submit="Advance status">
              <select name="code" className={input}>{openOnes.map((i) => <option key={i.code} value={i.code}>{i.code} · {i.status} · {i.title}</option>)}</select>
            </ActionForm>
          </Card>
        </div>
      )}
    </div>
  );
}
