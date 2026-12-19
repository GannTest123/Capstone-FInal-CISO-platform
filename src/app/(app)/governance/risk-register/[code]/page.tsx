import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePage } from "@/server/guard";
import { prisma } from "@/server/db";
import { Card, KV, PageHeader, Badge } from "@/components/ui/primitives";
import { LineViz } from "@/components/charts/charts";
import { RiskForm } from "@/components/forms/risk-form";
import { riskLookups } from "@/server/views/risk-lookups";
import { can, departmentScope } from "@/lib/rbac";
import { rating } from "@/lib/riskmath";
import { fmtDate } from "@/lib/utils";

export default async function RiskDetail({ params }: PageProps<"/governance/risk-register/[code]">) {
  const user = await requirePage("risk:read");
  const { code } = await params;
  const r = await prisma.risk.findFirst({ where: { code, ...departmentScope(user) }, include: { owner: true, department: true, businessService: true, history: { orderBy: { createdAt: "asc" } }, acceptances: true } });
  if (!r) notFound();
  const findings = r.businessServiceId ? await prisma.finding.findMany({ where: { businessServiceId: r.businessServiceId, status: { in: ["OPEN", "IN_PROGRESS"] } }, take: 10 }) : [];
  const editable = can(user, "risk:write");
  const l = editable ? await riskLookups() : null;
  const series = [...r.history.map((h) => ({ date: h.createdAt.toISOString().slice(0, 10), residual: h.residualScore, target: r.targetScore }))];
  return (
    <div className="space-y-3">
      <PageHeader title={`${r.code} · ${r.title}`} description={r.description} actions={<><Badge value={rating(r.residualScore)} /><Badge value={r.status} /></>} />
      <div className="grid gap-3 lg:grid-cols-3">
        <Card className="lg:col-span-2" title="Assessment">
          <KV cols={4} items={[
            ["Inherent likelihood", r.inherentLikelihood], ["Inherent impact", r.inherentImpact], ["Inherent risk", `${r.inherentScore} (${rating(r.inherentScore)})`], ["Control effectiveness", <Badge key="e" value={r.controlEffectiveness} />],
            ["Residual likelihood", r.residualLikelihood], ["Residual impact", r.residualImpact], ["Residual risk", `${r.residualScore} (${rating(r.residualScore)})`], ["Target risk", r.targetScore],
            ["Risk appetite", r.appetite], ["Treatment", r.treatment], ["Risk owner", r.owner.name], ["Review date", fmtDate(r.reviewDate)],
            ["Department", r.department.name], ["Business service", r.businessService?.name], ["Category", r.category], ["Existing controls", r.existingControls],
          ]} />
        </Card>
        <Card title="Residual risk history" subtitle="From RiskHistory (every change is recorded)"><LineViz data={series} x="date" series={[{ key: "residual", label: "Residual" }, { key: "target", label: "Target" }]} height={180} yDomain={[0, 25]} /></Card>
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <Card title="Open findings on the same business service">
          {findings.length === 0 ? <p className="text-[12px] text-muted">None.</p> : <ul className="text-[12px]">{findings.map((f) => <li key={f.id} className="flex gap-2 border-t py-1 first:border-0"><Link className="font-mono text-[11px] text-accent" href={`/management/gap-analysis/${f.code}`}>{f.code}</Link><Badge value={f.severity} /><span>{f.title}</span></li>)}</ul>}
        </Card>
        <Card title="Risk acceptances" actions={can(user, "acceptance:submit") ? <Link className="text-[12px] text-accent" href={`/governance/risk-acceptance?risk=${r.code}#submit`}>Request acceptance</Link> : null}>
          {r.acceptances.length === 0 ? <p className="text-[12px] text-muted">None.</p> : <ul className="text-[12px]">{r.acceptances.map((a) => <li key={a.id} className="flex gap-2 border-t py-1 first:border-0"><Link className="font-mono text-[11px] text-accent" href={`/governance/risk-acceptance/${a.code}`}>{a.code}</Link><Badge value={a.status} /><span>expires {fmtDate(a.expiresAt)}</span></li>)}</ul>}
        </Card>
      </div>
      {editable && l && (
        <Card title="Edit risk">
          <RiskForm r={{ ...r, ownerEmail: r.owner.email, departmentCode: r.department.code, serviceCode: r.businessService?.code, reviewDate: fmtDate(r.reviewDate) }} {...l} />
        </Card>
      )}
    </div>
  );
}
