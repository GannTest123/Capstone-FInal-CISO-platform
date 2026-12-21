import Link from "next/link";
import { ShieldCheck, Sparkles, FileWarning, Clock, Stamp, Siren } from "lucide-react";
import { requirePage } from "@/server/guard";
import { prisma } from "@/server/db";
import { dashboardData, composeBriefing, executiveData } from "@/server/dashboard";
import { Card, PageHeader, Badge } from "@/components/ui/primitives";
import { StatCard } from "@/components/dash/stat-card";
import { ScoreInfo } from "@/components/dash/score-info";
import { ProgressRing } from "@/components/dash/progress-ring";
import { AskAiButton } from "@/components/dash/ask-ai-button";
import { RiskHeatmap } from "@/components/dash/heatmap";
import { BriefingPanel } from "@/components/dash/briefing";
import { AreaViz, BarViz, RadarViz, DonutViz } from "@/components/charts/charts";
import { WidgetToggles } from "@/components/dash/widget-toggles";
import { can } from "@/lib/rbac";
import { cn } from "@/lib/utils";

const SEV_DOT: Record<string, string> = { CRITICAL: "bg-sev-critical", HIGH: "bg-sev-high", MEDIUM: "bg-sev-medium", LOW: "bg-sev-low" };
const BAND_BAR: Record<string, string> = { CRITICAL: "bg-sev-critical", HIGH: "bg-sev-high", MEDIUM: "bg-sev-medium", LOW: "bg-sev-low" };

export default async function ExecutiveOverview() {
  const user = await requirePage("dashboard:read");
  const [d, x, briefing] = await Promise.all([dashboardData(prisma), executiveData(prisma), composeBriefing(prisma)]);
  const canAsk = can(user, "agent:use");
  const question = "Prepare an executive briefing: what needs immediate attention, which risks increased, and which decisions need my approval. Cite records.";
  const sec = (key: string) => briefing.sections.find((s) => s.key === key);
  const attention = sec("attention"), decisions = sec("decisions");
  const exp = x.exposure;
  const mg = x.maturityGauge;

  // Analytics kept from the previous dashboard, below the five executive rows.
  const more: { id: string; title: string; subtitle?: string; span?: string; node: React.ReactNode }[] = [
    { id: "csf", title: "NIST CSF 2.0 functions (internal maturity)", subtitle: "Internal 0–5 scale mapped to CSF functions. Not an official NIST score.", node: <RadarViz data={d.csf.map((c) => ({ fn: c.fn, current: c.current, target: c.target }))} x="fn" series={[{ key: "current", label: "Current" }, { key: "target", label: "Target" }]} height={240} /> },
    { id: "dept", title: "Security maturity by department", subtitle: "Latest assessment, 0–5", node: <BarViz data={d.byDept} x="dept" series={[{ key: "current", label: "Current" }, { key: "target", label: "Target" }]} height={240} /> },
    { id: "compliance", title: "Regulatory compliance matrix", subtitle: "Obligations by source and status", span: "lg:col-span-2", node: (
      <div className="overflow-x-auto"><table className="w-full text-[13px]">
        <thead className="text-[11.5px] uppercase text-muted"><tr><th className="py-1 text-left font-semibold">Source</th>{d.statuses.map((s) => <th key={s} className="py-1 text-right font-semibold">{s.replaceAll("_", " ")}</th>)}<th className="py-1 text-right font-semibold">Evidence gaps</th></tr></thead>
        <tbody>{d.complianceMatrix.map((r) => (
          <tr key={r.source} className="border-t"><td className="py-1.5"><Link className="text-accent hover:underline" href={`/governance/compliance?source=${encodeURIComponent(r.source)}`}>{r.source}</Link></td>
            {d.statuses.map((s) => <td key={s} className="tabular py-1.5 text-right">{(r as unknown as Record<string, number>)[s]}</td>)}<td className="tabular py-1.5 text-right text-warn">{r.missingEvidence}</td></tr>
        ))}</tbody>
      </table></div>) },
    { id: "budget", title: "Cybersecurity budget distribution", subtitle: `FY${new Date().getUTCFullYear()} planned, PHP`, node: <DonutViz data={d.budgetDist} nameKey="category" valueKey="planned" format="php" height={240} /> },
    { id: "services", title: "Business services with security gaps", subtitle: "Open findings by severity", node: <BarViz data={d.serviceGaps} x="service" layout="vertical" height={270} series={[{ key: "critical", label: "Critical", color: "var(--sev-critical)", stack: "s" }, { key: "high", label: "High", color: "var(--sev-high)", stack: "s" }, { key: "other", label: "Medium/Low", color: "var(--sev-low)", stack: "s" }]} /> },
    { id: "sla", title: "Remediation SLA by team", subtitle: "% closed within SLA by remediating team (12 months)", node: <BarViz data={d.sla} x="team" series={[{ key: "withinSla", label: "% within SLA" }]} height={240} /> },
    { id: "roadmap", title: "Security roadmap progress", subtitle: "Average progress by theme (%)", node: <BarViz data={d.roadmapProgress} x="theme" series={[{ key: "progress", label: "Progress %" }]} height={240} /> },
  ];

  return (
    <div className="space-y-5">
      <PageHeader title="Executive Overview" description={`Bangko Demo Digital Bank (fictional) · every number is computed live from the database · last updated ${x.asOf.slice(0, 16).replace("T", " ")} UTC`} />

      {/* Evidence legend: verified records vs AI recommendations vs missing evidence. */}
      <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-ok/30 bg-ok/10 px-2.5 py-0.5 text-ok"><ShieldCheck className="h-3.5 w-3.5" />Verified record</span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-ai/30 bg-ai/10 px-2.5 py-0.5 text-ai"><Sparkles className="h-3.5 w-3.5" />AI recommendation (advisory, needs human review)</span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-info/30 bg-info/10 px-2.5 py-0.5 text-info"><FileWarning className="h-3.5 w-3.5" />Missing evidence (shown as UNKNOWN)</span>
      </div>

      {/* Row 1: executive KPI cards. */}
      <section aria-label="Key indicators" className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {x.kpiCards.map((k) => <StatCard key={k.key} k={k} />)}
      </section>

      {/* Row 2: executive intelligence. */}
      <section aria-label="Executive intelligence" className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-12">
        <div className="glass animate-rise relative overflow-hidden rounded-[20px] p-6 md:col-span-2 xl:col-span-6">
          <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-brand/30 blur-3xl" />
          <div aria-hidden className="pointer-events-none absolute -bottom-24 right-24 h-56 w-56 rounded-full bg-ai/25 blur-3xl" />
          <div className="relative">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-[13px] font-medium text-muted">Welcome back, {user.name}</p>
                <h2 className="text-[20px] font-bold">CISO executive briefing</h2>
                <p className="text-[12.5px] text-muted">Composed from database records by documented rules; every line cites its records.</p>
              </div>
              {canAsk && <AskAiButton question={question}>Ask AI Deputy CISO</AskAiButton>}
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {[attention, decisions].filter(Boolean).map((s) => (
                <div key={s!.key}>
                  <h3 className="mb-1.5 text-[12px] font-bold uppercase tracking-wide text-muted">{s!.title}</h3>
                  {s!.items.length === 0 ? <p className="text-[13px] text-muted">Nothing in the records for this period.</p> : (
                    <ul className="space-y-1.5">
                      {s!.items.slice(0, 3).map((it, i) => (
                        <li key={i} className="text-[13.5px] leading-snug">{it.text}{" "}
                          {it.refs.slice(0, 2).map((r) => <Link key={r.label + r.href} href={r.href} className="mr-1 inline-block rounded-md bg-panel-2 px-1 font-mono text-[11.5px] text-accent hover:underline">{r.label}</Link>)}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
            <a href="#briefing" className="mt-3 inline-block text-[13px] font-semibold text-accent hover:underline">Read the full briefing ↓</a>
          </div>
        </div>

        <Card title="Cybersecurity maturity" subtitle="Internal 0–5 scale" actions={<ScoreInfo doc={mg.doc} label="Cybersecurity maturity" />} className="xl:col-span-3">
          <div className="flex flex-col items-center">
            <ProgressRing value={mg.value} max={5} label={`Maturity ${mg.value.toFixed(2)} of 5`}>
              <span className="tabular text-[30px] font-bold leading-none">{mg.value.toFixed(2)}</span>
              <span className="text-[12px] text-muted">of 5.0</span>
            </ProgressRing>
            <div className="mt-3 flex w-full items-center justify-between rounded-[14px] bg-panel-2 px-3 py-2 text-[13px]">
              <span className="text-muted">Target <b className="text-fg">{mg.target.toFixed(1)}</b></span>
              <span className="text-muted">Previous <b className="text-fg">{mg.previous === null ? "—" : mg.previous.toFixed(2)}</b></span>
              <Link href={mg.href} className="font-semibold text-accent hover:underline">Details</Link>
            </div>
            <div className="mt-3 w-full">
              <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold uppercase tracking-wide text-muted"><span>Posture index components</span><ScoreInfo doc={x.posture.doc} label="Overall security posture" /></div>
              <ul className="space-y-2">{x.posture.parts.map((p) => (
                <li key={p.label}><Link href={p.href} className="block text-[12px]">
                  <div className="flex justify-between"><span className="text-muted">{p.label}</span><span className="tabular font-bold">{p.value.toFixed(1)}</span></div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-gradient-to-r from-[#0075FF] to-[#2CD9FF]" style={{ width: `${Math.min(100, p.value)}%` }} /></div>
                </Link></li>
              ))}</ul>
            </div>
          </div>
        </Card>

        <Card title="Enterprise risk exposure" subtitle={`${exp.total} open risks · ${exp.aboveTarget} above target`} actions={<ScoreInfo doc={exp.doc} label="Enterprise risk exposure" />} className="xl:col-span-3">
          <Link href={exp.rating.href} className="block rounded-[14px] bg-panel-2 px-3 py-2 hover:ring-1 hover:ring-accent/40">
            <div className="text-[12px] text-muted">Enterprise risk rating</div>
            <div className="tabular text-[20px] font-bold">{exp.rating.display}</div>
            <div className="text-[12px] text-muted">target {exp.rating.targetDisplay}{exp.rating.previous !== null && ` · previous ${exp.rating.previous.toFixed(1)}`}</div>
          </Link>
          <ul className="mt-3 space-y-2">
            {exp.bands.map((b) => (
              <li key={b.band}>
                <Link href={b.band === "CRITICAL" ? "/governance/risk-register?minResidual=20" : b.href} className="block">
                  <div className="flex items-center justify-between text-[13px]"><span className="flex items-center gap-1.5"><span className={cn("h-2 w-2 rounded-full", SEV_DOT[b.band])} />{b.band.toLowerCase()}</span><span className="tabular font-bold">{b.count}</span></div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10"><div className={cn("h-full rounded-full", BAND_BAR[b.band])} style={{ width: `${exp.total ? (b.count / exp.total) * 100 : 0}%` }} /></div>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </section>

      {/* Row 3: security analytics. */}
      <section aria-label="Security analytics" className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-12">
        <Card title="Vulnerability remediation trend" subtitle="Opened vs remediated per month (12 months)" className="md:col-span-2 xl:col-span-6">
          <AreaViz data={d.vulnTrend} x="month" series={[{ key: "opened", label: "Opened" }, { key: "remediated", label: "Remediated", color: "var(--s3)" }]} height={260} />
        </Card>
        <Card title="Security incidents by severity" subtitle="Last 12 months · SEV1 critical, SEV2 high, SEV3 medium, SEV4 low" className="xl:col-span-3">
          <BarViz data={x.incidentsBySeverity} x="severity" colorBy="sev" series={[{ key: "active", label: "Active", stack: "i" }, { key: "resolved", label: "Resolved or closed", color: "var(--gray)", stack: "i" }]} height={260} />
        </Card>
        <Card title="SLA compliance trend" subtitle="% of vulnerabilities remediated within SLA, by month" className="xl:col-span-3">
          <AreaViz data={x.slaTrend} x="month" series={[{ key: "withinSla", label: "% within SLA", color: "var(--s3)" }]} height={260} yDomain={[0, 100]} unit="%" />
        </Card>
      </section>

      {/* Row 4: risk and control coverage. */}
      <section aria-label="Risk and control coverage" className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-12">
        <Card title="Enterprise risk heatmap" subtitle="Residual likelihood × impact, open risks. Click a cell to drill down." className="xl:col-span-4"><RiskHeatmap heat={d.heat} /></Card>
        <Card title="Security control coverage" subtitle="Coverage cells by capability; N/A excluded" className="xl:col-span-4">
          <BarViz data={d.coverage} x="capability" layout="vertical" height={330} series={[{ key: "verified", label: "Verified", color: "var(--ok)", stack: "a" }, { key: "partial", label: "Partial", color: "var(--warn)", stack: "a" }, { key: "missing", label: "Missing", color: "var(--bad)", stack: "a" }, { key: "unknown", label: "Unknown", color: "var(--info)", stack: "a" }]} />
        </Card>
        <Card title="Security tool effectiveness" subtitle="Operational effectiveness score (0–100) from control testing" className="md:col-span-2 xl:col-span-4">
          <BarViz data={d.tools.map((t) => ({ name: t.name, effectiveness: t.effectiveness, href: t.href }))} x="name" layout="vertical" height={330} series={[{ key: "effectiveness", label: "Effectiveness" }]} />
        </Card>
      </section>

      {/* Row 5: actionable intelligence. */}
      <section aria-label="Actionable intelligence" className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <Card title="Top cybersecurity risks" subtitle="Open risks by residual score" className="xl:col-span-8">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-[13.5px]">
              <thead className="text-[11.5px] uppercase tracking-wide text-muted"><tr><th className="pb-2 text-left font-semibold">Risk</th><th className="pb-2 text-left font-semibold">Owner</th><th className="pb-2 text-left font-semibold">Treatment</th><th className="pb-2 text-right font-semibold">Inherent → residual</th><th className="w-40 pb-2 pl-4 text-left font-semibold">Residual vs 25</th></tr></thead>
              <tbody>{d.topRisks.slice(0, 7).map((r) => (
                <tr key={r.code} className="border-t">
                  <td className="py-2 pr-2"><Link href={`/governance/risk-register/${r.code}`} className="font-mono text-[12px] text-accent hover:underline">{r.code}</Link> <span className="ml-1">{r.title}</span></td>
                  <td className="py-2 pr-2 text-muted">{r.owner}</td>
                  <td className="py-2 pr-2"><Badge value={r.treatment} /></td>
                  <td className="tabular py-2 text-right"><span className="text-muted">{r.inherent} →</span> <b>{r.residual}</b> <span className="text-muted">/ target {r.target}</span></td>
                  <td className="py-2 pl-4"><div className="h-1.5 overflow-hidden rounded-full bg-white/10"><div className={cn("h-full rounded-full", r.residual >= 20 ? "bg-sev-critical" : r.residual >= 12 ? "bg-sev-high" : r.residual >= 6 ? "bg-sev-medium" : "bg-sev-low")} style={{ width: `${(r.residual / 25) * 100}%` }} /></div></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </Card>

        <Card title="Recent security events" subtitle="Latest incidents by detection time" actions={<Siren className="h-4 w-4 text-muted" />} className="xl:col-span-4">
          <ol className="relative ml-2 border-l border-white/10">
            {x.events.map((e) => (
              <li key={e.code} className="mb-3 ml-4 last:mb-0">
                <span className={cn("absolute -left-[5px] mt-1.5 h-2.5 w-2.5 rounded-full ring-4 ring-[#0b1437]", SEV_DOT[e.severity] ?? "bg-gray")} />
                <Link href={e.href} className="text-[13.5px] font-semibold hover:underline">{e.title}</Link>
                <div className="flex flex-wrap items-center gap-1.5 text-[12px] text-muted">
                  <span className="font-mono">{e.code}</span><span>{e.sev}</span><Badge value={e.status} />{e.bsp && <Badge value="BSP REPORTABLE" className="text-warn" />}
                  <span>{e.at.slice(0, 16).replace("T", " ")} UTC</span>
                </div>
              </li>
            ))}
          </ol>
        </Card>

        <Card title="Overdue remediation activities" subtitle={`${x.overdue.taskCount} remediation tasks past due`} actions={<Clock className="h-4 w-4 text-muted" />} className="xl:col-span-6">
          <div className="mb-3 grid grid-cols-3 gap-2 text-center">
            <Link href="/management/team" className="rounded-[14px] bg-panel-2 py-2 hover:ring-1 hover:ring-accent/40"><div className="tabular text-[20px] font-bold">{x.overdue.taskCount}</div><div className="text-[12px] text-muted">tasks</div></Link>
            <Link href={x.overdue.vulnHref} className="rounded-[14px] bg-panel-2 py-2 hover:ring-1 hover:ring-accent/40"><div className="tabular text-[20px] font-bold">{x.overdue.vulns}</div><div className="text-[12px] text-muted">vulnerabilities past SLA</div></Link>
            <Link href="/governance/audit" className="rounded-[14px] bg-panel-2 py-2 hover:ring-1 hover:ring-accent/40"><div className="tabular text-[20px] font-bold">{x.overdue.audit}</div><div className="text-[12px] text-muted">audit findings past due</div></Link>
          </div>
          {x.overdue.tasks.length === 0 ? <p className="text-[13px] text-muted">No remediation tasks are past due.</p> : (
            <ul className="divide-y text-[13.5px]">{x.overdue.tasks.map((t) => (
              <li key={t.code} className="flex items-center gap-2 py-2">
                <Link href={t.href} className="font-mono text-[12px] text-accent hover:underline">{t.code}</Link>
                <span className="min-w-0 flex-1 truncate" title={t.title}>{t.title}</span>
                <span className="hidden text-[12px] text-muted sm:inline">{t.owner ?? "unassigned"}</span>
                <span className="tabular rounded-md bg-bad/15 px-1.5 text-[12px] font-semibold text-bad">{t.daysLate}d late</span>
              </li>
            ))}</ul>
          )}
        </Card>

        <Card title="Pending risk acceptances" subtitle="Awaiting security review, risk review or business approval" actions={<Stamp className="h-4 w-4 text-muted" />} className="xl:col-span-6">
          {x.pending.length === 0 ? <p className="text-[13px] text-muted">No risk acceptances are waiting for a decision.</p> : (
            <ul className="divide-y text-[13.5px]">{x.pending.map((a) => (
              <li key={a.code} className="flex flex-wrap items-center gap-2 py-2">
                <Link href={a.href} className="font-mono text-[12px] text-accent hover:underline">{a.code}</Link>
                <span className="min-w-0 flex-1 truncate" title={a.subject}>{a.subject}</span>
                <Badge value={a.status} />
                <span className="text-[12px] text-muted">expires {a.expires}</span>
              </li>
            ))}</ul>
          )}
          <Link href="/governance/risk-acceptance" className="mt-2 inline-block text-[13px] font-semibold text-accent hover:underline">Open the acceptance workflow</Link>
        </Card>
      </section>

      <BriefingPanel b={briefing} aiHref={canAsk ? `/executive/deputy-ciso?q=${encodeURIComponent(question)}` : undefined} />

      <section aria-label="More analytics">
        <h2 className="mb-2 text-[18px] font-bold">More analytics</h2>
        <WidgetToggles ids={more.map((w) => ({ id: w.id, title: w.title }))}>
          {more.map((w) => (
            <div key={w.id} data-widget={w.id} className={w.span}>
              <Card title={w.title} subtitle={w.subtitle} className="h-full">{w.node}</Card>
            </div>
          ))}
        </WidgetToggles>
      </section>
      <p className="text-[12px] text-muted">Coverage legend: <Badge value="GREEN" /> verified <Badge value="AMBER" /> partial <Badge value="RED" /> missing <Badge value="BLUE" /> unknown. Severity: <Badge value="CRITICAL" /> <Badge value="HIGH" /> <Badge value="MEDIUM" /> <Badge value="LOW" />. Every chart has a table view (icon at top right). All data is synthetic.</p>
    </div>
  );
}
