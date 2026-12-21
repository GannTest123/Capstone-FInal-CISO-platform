import Link from "next/link";
import { requirePage } from "@/server/guard";
import { prisma } from "@/server/db";
import { Card, PageHeader, Badge, btnPrimary } from "@/components/ui/primitives";
import { KpiTile } from "@/components/dash/kpi-tile";
import { kpisWithHistory } from "@/server/metrics";
import { REPORT_TYPES } from "@/server/reports";
import { can } from "@/lib/rbac";
import { fmtDate } from "@/lib/utils";

export default async function Board() {
  const user = await requirePage("board:read");
  const [kpis, risks, reports, invs] = await Promise.all([
    kpisWithHistory(prisma),
    prisma.risk.findMany({ where: { status: { not: "CLOSED" }, residualScore: { gte: 16 } }, include: { owner: true }, orderBy: { residualScore: "desc" }, take: 6 }),
    prisma.report.findMany({ where: { reportType: { in: ["QUARTERLY_BOARD", "MONTHLY_CISO", "ANNUAL_STRATEGY", "ENTERPRISE_RISK"] } }, include: { approvedBy: true }, orderBy: { createdAt: "desc" }, take: 10 }),
    prisma.investment.findMany({ where: { status: { in: ["PROPOSED", "IN_REVIEW"] } } }),
  ]);
  return (
    <div className="space-y-3">
      <PageHeader title="Board Reporting" description="Board-level view: headline indicators, risks for the board, decisions, and approved reports" actions={can(user, "report:read") ? <Link href="/intelligence/reports" className={btnPrimary}>Reporting center</Link> : null} />
      <div className="grid grid-cols-2 gap-2 md:grid-cols-5">{kpis.filter((k) => ["risk_rating", "critical_risks", "compliance", "maturity", "budget_util"].includes(k.key)).map((k) => <KpiTile key={k.key} k={k} />)}</div>
      <div className="grid gap-3 lg:grid-cols-2">
        <Card title="Risks to present to the board" subtitle="Open risks with residual score ≥ 16">
          <ul className="divide-y text-[13.5px]">{risks.map((r) => <li key={r.id} className="py-1.5"><div className="flex items-center gap-2"><span className="font-mono text-[12px] text-muted">{r.code}</span><span className="font-medium">{r.title}</span></div><div className="text-[12.5px] text-muted">Residual {r.residualScore} vs target {r.targetScore} · owner {r.owner.name} · treatment {r.treatment.toLowerCase()}</div></li>)}</ul>
        </Card>
        <Card title="Decisions pending" subtitle="Investment proposals awaiting approval">
          <ul className="divide-y text-[13.5px]">{invs.map((i) => <li key={i.id} className="flex justify-between py-1.5"><span>{i.title}</span><span className="tabular">{new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", notation: "compact" }).format(Number(i.amountPhp))}</span></li>)}</ul>
        </Card>
      </div>
      <Card title="Board and executive reports">
        {reports.length === 0 ? <p className="text-[13px] text-muted">No board reports yet. Generate a quarterly board report in the reporting center; it must be approved before distribution.</p> : (
          <ul className="divide-y text-[13.5px]">{reports.map((r) => <li key={r.id} className="flex items-center gap-2 py-1.5"><Badge value={r.status} /><span>{REPORT_TYPES[r.reportType]}</span><span className="text-muted">{fmtDate(r.createdAt)}{r.approvedBy ? ` · approved by ${r.approvedBy.name}` : ""}</span>{can(user, "report:read") && <Link className="ml-auto text-accent" href={`/intelligence/reports/${r.code}`}>Open</Link>}</li>)}</ul>
        )}
      </Card>
    </div>
  );
}
