import Link from "next/link";
import { requirePage } from "@/server/guard";
import { prisma } from "@/server/db";
import { Card, PageHeader, Stat, StatGrid } from "@/components/ui/primitives";
import { RiskHeatmap } from "@/components/dash/heatmap";
import { BarViz, LineViz } from "@/components/charts/charts";

export default async function EnterpriseRisk() {
  await requirePage("risk:read");
  const [risks, snaps] = await Promise.all([
    prisma.risk.findMany({ where: { status: { not: "CLOSED" } }, include: { department: true, owner: true } }),
    prisma.metricSnapshot.findMany({ where: { metric: { in: ["risk_rating", "critical_risks"] }, departmentId: null }, orderBy: { period: "asc" } }),
  ]);
  const heat: number[][] = Array.from({ length: 5 }, () => Array(5).fill(0));
  const inh: number[][] = Array.from({ length: 5 }, () => Array(5).fill(0));
  for (const r of risks) { heat[r.residualLikelihood - 1][r.residualImpact - 1]++; inh[r.inherentLikelihood - 1][r.inherentImpact - 1]++; }
  const cats = [...new Set(risks.map((r) => r.category))].map((c) => { const rs = risks.filter((r) => r.category === c); return { category: c, avgResidual: +(rs.reduce((s, r) => s + r.residualScore, 0) / rs.length).toFixed(1), avgTarget: +(rs.reduce((s, r) => s + r.targetScore, 0) / rs.length).toFixed(1) }; });
  const depts = [...new Set(risks.map((r) => r.department.code))].map((d) => ({ dept: d, critical: risks.filter((r) => r.department.code === d && r.residualScore >= 20).length, high: risks.filter((r) => r.department.code === d && r.residualScore >= 12 && r.residualScore < 20).length }));
  const periods = [...new Set(snaps.map((s) => s.period.toISOString().slice(0, 7)))];
  const trend = periods.map((p) => ({ month: p, rating: snaps.find((s) => s.metric === "risk_rating" && s.period.toISOString().startsWith(p))?.value ?? null, critical: snaps.find((s) => s.metric === "critical_risks" && s.period.toISOString().startsWith(p))?.value ?? null }));
  const appetiteBreach = risks.filter((r) => (r.appetite === "LOW" && r.residualScore >= 12) || (r.appetite === "MODERATE" && r.residualScore >= 20));
  return (
    <div className="space-y-3">
      <PageHeader title="Enterprise Risk Management" description="Inherent vs residual exposure, appetite breaches and trend" />
      <StatGrid>
        <Stat label="Open risks" value={risks.length} href="/governance/risk-register" />
        <Stat label="Average inherent" value={(risks.reduce((s, r) => s + r.inherentScore, 0) / (risks.length || 1)).toFixed(1)} />
        <Stat label="Average residual" value={(risks.reduce((s, r) => s + r.residualScore, 0) / (risks.length || 1)).toFixed(1)} />
        <Stat label="Outside appetite" value={appetiteBreach.length} tone="bad" sub="low appetite ≥12 or moderate ≥20" />
        <Stat label="Ineffective controls" value={risks.filter((r) => r.controlEffectiveness === "INEFFECTIVE").length} tone="warn" />
        <Stat label="Mitigate / accept / transfer" value={`${risks.filter((r) => r.treatment === "MITIGATE").length} / ${risks.filter((r) => r.treatment === "ACCEPT").length} / ${risks.filter((r) => r.treatment === "TRANSFER").length}`} />
      </StatGrid>
      <div className="grid gap-3 lg:grid-cols-3">
        <Card title="Inherent risk heatmap"><RiskHeatmap heat={inh} /></Card>
        <Card title="Residual risk heatmap" subtitle="Click a cell to open the register"><RiskHeatmap heat={heat} /></Card>
        <Card title="Risk trend (monthly snapshots)"><LineViz data={trend} x="month" series={[{ key: "rating", label: "Avg residual" }, { key: "critical", label: "Critical risks" }]} height={220} /></Card>
        <Card title="Residual vs target by category"><BarViz data={cats} x="category" series={[{ key: "avgResidual", label: "Avg residual" }, { key: "avgTarget", label: "Avg target" }]} height={220} /></Card>
        <Card title="Critical and high risks by department"><BarViz data={depts} x="dept" series={[{ key: "critical", label: "Critical", color: "var(--bad)", stack: "a" }, { key: "high", label: "High", color: "var(--warn)", stack: "a" }]} height={220} /></Card>
        <Card title="Outside risk appetite">
          <ul className="divide-y text-[13px]">{appetiteBreach.slice(0, 10).map((r) => <li key={r.id} className="flex gap-2 py-1"><Link className="font-mono text-[12px] text-accent" href={`/governance/risk-register/${r.code}`}>{r.code}</Link><span className="flex-1 truncate">{r.title}</span><span className="tabular">{r.residualScore}</span><span className="text-muted">{r.appetite.toLowerCase()}</span></li>)}</ul>
        </Card>
      </div>
    </div>
  );
}
