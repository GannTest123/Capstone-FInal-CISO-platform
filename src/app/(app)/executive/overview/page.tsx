import Link from "next/link";
import { requirePage } from "@/server/guard";
import { prisma } from "@/server/db";
import { dashboardData, composeBriefing } from "@/server/dashboard";
import { Card, PageHeader, Badge } from "@/components/ui/primitives";
import { KpiTile } from "@/components/dash/kpi-tile";
import { RiskHeatmap } from "@/components/dash/heatmap";
import { BriefingPanel } from "@/components/dash/briefing";
import { BarViz, LineViz, RadarViz, DonutViz } from "@/components/charts/charts";
import { WidgetToggles } from "@/components/dash/widget-toggles";
import { can } from "@/lib/rbac";

export default async function ExecutiveOverview() {
  const user = await requirePage("dashboard:read");
  const [d, briefing] = await Promise.all([dashboardData(prisma), composeBriefing(prisma)]);
  const q = encodeURIComponent("Prepare an executive briefing: what needs immediate attention, which risks increased, and which decisions need my approval. Cite records.");

  const widgets: { id: string; title: string; subtitle?: string; span?: string; node: React.ReactNode }[] = [
    { id: "heatmap", title: "1 · Cybersecurity risk heatmap", subtitle: "Residual likelihood × impact, open risks. Click a cell to drill down.", node: <RiskHeatmap heat={d.heat} /> },
    { id: "csf", title: "2 · NIST CSF 2.0 functions (internal maturity)", subtitle: "Internal 0–5 scale mapped to CSF functions. Not an official NIST score.", node: <RadarViz data={d.csf.map((c) => ({ fn: c.fn, current: c.current, target: c.target }))} x="fn" series={[{ key: "current", label: "Current" }, { key: "target", label: "Target" }]} height={230} /> },
    { id: "dept", title: "3 · Security maturity by department", subtitle: "Latest assessment, 0–5", node: <BarViz data={d.byDept} x="dept" series={[{ key: "current", label: "Current" }, { key: "target", label: "Target" }]} height={230} /> },
    { id: "vuln", title: "4 · Vulnerability remediation trend", subtitle: "Opened vs remediated per month", node: <LineViz data={d.vulnTrend} x="month" series={[{ key: "opened", label: "Opened" }, { key: "remediated", label: "Remediated" }]} height={230} /> },
    { id: "coverage", title: "5 · Security control coverage", subtitle: "Cells by capability; N/A excluded. Click a bar to open the matrix.", span: "xl:col-span-2", node: <BarViz data={d.coverage} x="capability" layout="vertical" height={330} series={[{ key: "verified", label: "Verified", color: "var(--ok)", stack: "a" }, { key: "partial", label: "Partial", color: "var(--warn)", stack: "a" }, { key: "missing", label: "Missing", color: "var(--bad)", stack: "a" }, { key: "unknown", label: "Unknown", color: "var(--info)", stack: "a" }]} /> },
    { id: "compliance", title: "6 · Regulatory compliance matrix", subtitle: "Obligations by source and status", node: (
      <table className="w-full text-[12px]">
        <thead className="text-[10.5px] uppercase text-muted"><tr><th className="py-1 text-left font-medium">Source</th>{d.statuses.map((s) => <th key={s} className="py-1 text-right font-medium">{s.replaceAll("_", " ")}</th>)}<th className="py-1 text-right font-medium">Evidence gaps</th></tr></thead>
        <tbody>{d.complianceMatrix.map((r) => (
          <tr key={r.source} className="border-t"><td className="py-1"><Link className="text-accent hover:underline" href={`/governance/compliance?source=${encodeURIComponent(r.source)}`}>{r.source}</Link></td>
            {d.statuses.map((s) => <td key={s} className="tabular py-1 text-right">{(r as unknown as Record<string, number>)[s]}</td>)}<td className="tabular py-1 text-right text-warn">{r.missingEvidence}</td></tr>
        ))}</tbody>
      </table>) },
    { id: "tools", title: "7 · Security tool effectiveness", subtitle: "Operational effectiveness score (0–100). Click to open the product.", node: <BarViz data={d.tools.map((t) => ({ name: t.name, effectiveness: t.effectiveness, href: t.href }))} x="name" layout="vertical" height={420} series={[{ key: "effectiveness", label: "Effectiveness" }]} /> },
    { id: "budget", title: "8 · Cybersecurity budget distribution", subtitle: `FY${new Date().getUTCFullYear()} planned, PHP`, node: <DonutViz data={d.budgetDist} nameKey="category" valueKey="planned" format="php" height={230} /> },
    { id: "toprisks", title: "9 · Top enterprise cybersecurity risks", subtitle: "By residual score", node: (
      <ul className="divide-y text-[12px]">{d.topRisks.map((r) => (
        <li key={r.code} className="flex items-center gap-2 py-1"><Link href={`/governance/risk-register/${r.code}`} className="font-mono text-[11px] text-accent">{r.code}</Link><span className="min-w-0 flex-1 truncate" title={r.title}>{r.title}</span><span className="tabular text-muted">{r.inherent}→</span><span className="tabular font-semibold">{r.residual}</span><span className="tabular text-muted">/{r.target}</span></li>
      ))}</ul>) },
    { id: "services", title: "10 · Business services with security gaps", subtitle: "Open findings by severity", node: <BarViz data={d.serviceGaps} x="service" layout="vertical" height={260} series={[{ key: "critical", label: "Critical", color: "var(--bad)", stack: "s" }, { key: "high", label: "High", color: "var(--warn)", stack: "s" }, { key: "other", label: "Medium/Low", color: "var(--info)", stack: "s" }]} /> },
    { id: "sla", title: "11 · Remediation SLA performance", subtitle: "% closed within SLA by remediating team (12 months)", node: <BarViz data={d.sla} x="team" series={[{ key: "withinSla", label: "% within SLA" }]} height={230} /> },
    { id: "roadmap", title: "12 · Security roadmap progress", subtitle: "Average progress by theme (%)", node: <BarViz data={d.roadmapProgress} x="theme" series={[{ key: "progress", label: "Progress %" }]} height={230} /> },
  ];

  return (
    <div className="space-y-3">
      <PageHeader title="Executive Overview" description={`Bangko Demo Digital Bank · numbers computed live from the database · previous period from monthly snapshots (${d.kpis[0]?.snapshotAsOf?.slice(0, 7) ?? "n/a"})`} />
      <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-5">{d.kpis.map((k) => <KpiTile key={k.key} k={k} />)}</div>
      <BriefingPanel b={briefing} aiHref={can(user, "agent:use") ? `/executive/deputy-ciso?q=${q}` : undefined} />
      <WidgetToggles ids={widgets.map((w) => ({ id: w.id, title: w.title }))}>
        {widgets.map((w) => (
          <div key={w.id} data-widget={w.id} className={w.span}>
            <Card title={w.title} subtitle={w.subtitle} className="h-full">{w.node}</Card>
          </div>
        ))}
      </WidgetToggles>
      <p className="text-[11px] text-muted">Legend: <Badge value="GREEN" /> verified <Badge value="AMBER" /> partial <Badge value="RED" /> missing <Badge value="BLUE" /> unknown. Every chart has a table view (icon at top right).</p>
    </div>
  );
}
