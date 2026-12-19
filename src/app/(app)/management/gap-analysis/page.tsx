import Link from "next/link";
import { requirePage } from "@/server/guard";
import { prisma } from "@/server/db";
import { Card, PageHeader, Stat, StatGrid, Badge } from "@/components/ui/primitives";
import { DataTable } from "@/components/ui/data-table";
import { cn } from "@/lib/utils";

const CLASSES = ["MISSING_CONTROL", "PARTIAL_IMPLEMENTATION", "INEFFECTIVE_CONTROL", "MISCONFIGURATION", "VISIBILITY_GAP", "PROCESS_GAP", "GOVERNANCE_GAP", "TECHNOLOGY_GAP", "STAFFING_GAP", "EVIDENCE_GAP", "UNKNOWN"];
const OPEN = ["OPEN", "IN_PROGRESS"];

export default async function GapAnalysis({ searchParams }: PageProps<"/management/gap-analysis">) {
  await requirePage("gap:read");
  const sp = await searchParams;
  const service = typeof sp.service === "string" ? sp.service : null;
  const [services, findings] = await Promise.all([
    prisma.businessService.findMany({ orderBy: [{ criticality: "desc" }, { name: "asc" }] }),
    prisma.finding.findMany({ include: { businessService: true, riskOwner: true, technicalOwner: true, assets: true, evidence: true }, orderBy: [{ severity: "asc" }, { dueDate: "asc" }] }),
  ]);
  const open = findings.filter((f) => OPEN.includes(f.status));
  const max = Math.max(1, ...services.flatMap((s) => CLASSES.map((c) => open.filter((f) => f.businessServiceId === s.id && f.classification === c).length)));
  let rows = findings;
  if (service) rows = rows.filter((f) => f.businessService?.code === service);
  if (typeof sp.severity === "string") rows = rows.filter((f) => f.severity === sp.severity);
  if (typeof sp.domain === "string") rows = rows.filter((f) => f.domain === sp.domain);
  if (typeof sp.cls === "string") rows = rows.filter((f) => f.classification === sp.cls);
  const selected = services.find((s) => s.code === service);
  return (
    <div className="space-y-3">
      <PageHeader title="Security Gap Analysis" description="Findings across services, assets, identities, third parties, AI and processes. Verified gaps are distinguished from missing evidence." />
      <StatGrid>
        <Stat label="Open findings" value={open.length} />
        <Stat label="Critical open" value={open.filter((f) => f.severity === "CRITICAL").length} tone="bad" href="/management/gap-analysis?severity=CRITICAL" />
        <Stat label="Verified gaps" value={open.filter((f) => f.verification === "VERIFIED").length} />
        <Stat label="Evidence gaps (unverified)" value={open.filter((f) => f.verification === "EVIDENCE_GAP").length} tone="info" />
        <Stat label="Overdue" value={open.filter((f) => f.dueDate < new Date()).length} tone="warn" />
        <Stat label="Raised by AI agents" value={findings.filter((f) => f.source === "AGENT").length} tone="ai" />
      </StatGrid>
      <Card title="Heatmap: business service × finding classification" subtitle="Open findings. Select a service to see all its deficiencies.">
        <div className="overflow-x-auto">
          <table className="border-separate border-spacing-[2px] text-[11px]">
            <thead><tr><th className="min-w-48 text-left font-medium text-muted">Service</th>{CLASSES.map((c) => <th key={c} className="w-16 align-bottom font-medium text-muted"><Link href={`/management/gap-analysis?cls=${c}`} className="mx-auto block w-16 leading-tight hover:text-fg">{c.replaceAll("_", " ").toLowerCase()}</Link></th>)}<th className="font-medium text-muted">Total</th></tr></thead>
            <tbody>{services.map((s) => {
              const sf = open.filter((f) => f.businessServiceId === s.id);
              return (
                <tr key={s.id}>
                  <td><Link href={`/management/gap-analysis?service=${s.code}`} className={cn("block truncate pr-2 hover:text-accent", service === s.code && "font-semibold text-accent")}>{s.name}</Link></td>
                  {CLASSES.map((c) => { const n = sf.filter((f) => f.classification === c).length; const crit = sf.some((f) => f.classification === c && f.severity === "CRITICAL");
                    return <td key={c}><Link href={`/management/gap-analysis?service=${s.code}&cls=${c}`} title={`${s.name} · ${c}: ${n}`} className={cn("flex h-6 w-16 items-center justify-center rounded-sm tabular", n === 0 ? "bg-panel-2 text-muted" : crit ? "bg-bad/80 text-white" : "text-white")} style={n && !crit ? { background: `color-mix(in oklab, var(--warn) ${30 + (n / max) * 60}%, transparent)` } : undefined}>{n || ""}</Link></td>; })}
                  <td className="tabular pl-2">{sf.length}</td>
                </tr>
              );
            })}</tbody>
          </table>
        </div>
        <p className="mt-1 text-[11px] text-muted">Red cells contain at least one critical finding; amber intensity scales with count.</p>
      </Card>
      <Card title={`Findings${selected ? ` · ${selected.name}` : ""}${sp.cls ? ` · ${String(sp.cls).replaceAll("_", " ").toLowerCase()}` : ""}${sp.severity ? ` · ${sp.severity}` : ""}`} actions={(service || sp.cls || sp.severity || sp.domain) ? <Link href="/management/gap-analysis" className="text-[12px] text-accent">Clear filter</Link> : null}>
        <DataTable exportName="findings" rows={rows.map((f) => ({ code: f.code, title: f.title, domain: f.domain, classification: f.classification, verification: f.verification, severity: f.severity, service: f.businessService?.name ?? null, assets: f.assets.length, evidence: f.evidence.length, riskOwner: f.riskOwner?.name ?? null, due: f.dueDate.toISOString(), status: f.status, source: f.source, _href: `/management/gap-analysis/${f.code}` }))}
          columns={[{ key: "code", label: "ID", type: "mono", link: "_href" }, { key: "title", label: "Title" }, { key: "domain", label: "Domain", filter: true }, { key: "classification", label: "Classification", type: "badge", filter: true }, { key: "verification", label: "Verified?", type: "badge", filter: true }, { key: "severity", label: "Severity", type: "badge", filter: true }, { key: "service", label: "Service" }, { key: "assets", label: "Assets", type: "number" }, { key: "evidence", label: "Evidence", type: "number" }, { key: "riskOwner", label: "Risk owner" }, { key: "due", label: "Due", type: "date" }, { key: "status", label: "Status", type: "badge", filter: true }, { key: "source", label: "Source", filter: true }]} />
      </Card>
      <p className="text-[11px] text-muted"><Badge value="VERIFIED" /> gap confirmed with evidence · <Badge value="EVIDENCE_GAP" /> control may exist but evidence is missing, so it is not counted as a verified gap.</p>
    </div>
  );
}
