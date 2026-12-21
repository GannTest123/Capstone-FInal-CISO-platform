import Link from "next/link";
import { requirePage } from "@/server/guard";
import { prisma } from "@/server/db";
import { Card, PageHeader, Stat, StatGrid, input, label } from "@/components/ui/primitives";
import { DataTable } from "@/components/ui/data-table";
import { BarViz, LineViz } from "@/components/charts/charts";
import { ActionForm } from "@/components/ui/action-form";
import { importVulns } from "@/app/actions/vulns";
import { can, departmentScope } from "@/lib/rbac";

const OPEN = ["OPEN", "IN_PROGRESS", "REOPENED"];

export default async function Vulns({ searchParams }: PageProps<"/operations/vulnerabilities">) {
  const user = await requirePage("vuln:read");
  const sp = await searchParams;
  const now = new Date();
  const vulns = await prisma.vulnerability.findMany({ where: departmentScope(user), include: { asset: true, department: true }, orderBy: { priorityScore: "desc" } });
  const policies = await prisma.slaPolicy.findMany();
  const open = vulns.filter((v) => OPEN.includes(v.status));
  const overdue = open.filter((v) => v.slaDueAt < now);
  const closed = vulns.filter((v) => v.remediatedAt);
  const onTime = closed.filter((v) => v.remediatedAt! <= v.slaDueAt);
  const ageDays = (v: (typeof vulns)[number]) => Math.floor((now.getTime() - v.detectedAt.getTime()) / 86400000);
  const buckets = [["0–7", 0, 7], ["8–30", 8, 30], ["31–60", 31, 60], ["61–90", 61, 90], ["90+", 91, 1e9]] as const;
  const aging = buckets.map(([b, lo, hi]) => ({ bucket: b, open: open.filter((v) => ageDays(v) >= lo && ageDays(v) <= hi).length }));
  const recurring = new Map<string, number>();
  for (const v of vulns) if (v.recurrenceKey) recurring.set(v.recurrenceKey, (recurring.get(v.recurrenceKey) ?? 0) + 1);
  const recurringRows = [...recurring.entries()].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const teams = [...new Set(vulns.map((v) => v.department.code))];
  const byTeam = teams.map((t) => {
    const vs = vulns.filter((v) => v.department.code === t), c = vs.filter((v) => v.remediatedAt);
    const mttr = c.length ? Math.round(c.reduce((s, v) => s + (v.remediatedAt!.getTime() - v.detectedAt.getTime()) / 86400000, 0) / c.length) : null;
    return { team: t, withinSla: c.length ? Math.round((c.filter((v) => v.remediatedAt! <= v.slaDueAt).length / c.length) * 100) : 0, overdue: vs.filter((v) => OPEN.includes(v.status) && v.slaDueAt < now).length, mttr, href: `/operations/vulnerabilities?team=${t}` };
  });
  const causes = [...new Set(vulns.map((v) => v.rootCause).filter(Boolean))] as string[];
  const rootCauses = causes.map((c) => ({ cause: c.replaceAll("_", " "), late: vulns.filter((v) => v.rootCause === c && ((v.remediatedAt && v.remediatedAt > v.slaDueAt) || (OPEN.includes(v.status) && v.slaDueAt < now))).length })).sort((a, b) => b.late - a.late);
  const months: string[] = []; for (let i = 11; i >= 0; i--) months.push(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)).toISOString().slice(0, 7));
  const trend = months.map((m) => { const c = closed.filter((v) => v.remediatedAt!.toISOString().startsWith(m)); return { month: m, withinSla: c.length ? Math.round((c.filter((v) => v.remediatedAt! <= v.slaDueAt).length / c.length) * 100) : null }; });

  let rows = vulns;
  if (sp.overdue) rows = overdue;
  if (typeof sp.team === "string") rows = rows.filter((v) => v.department.code === sp.team);
  if (typeof sp.severity === "string") rows = rows.filter((v) => v.severity === sp.severity && OPEN.includes(v.status));
  const crit = policies.find((p) => p.severity === "CRITICAL");

  return (
    <div className="space-y-3">
      <PageHeader title="Vulnerability Management" description={`Risk-based prioritisation (CVSS, EPSS, KEV, asset criticality, exposure). Critical SLA: ${crit?.days ?? "?"} ${crit?.calendar.toLowerCase() ?? ""} days from ${crit?.startEvent.toLowerCase() ?? ""}.`}
        actions={<Link href={`/intelligence/agents/VULN_MGMT?q=${encodeURIComponent("Why are we missing our vulnerability remediation SLA? Review historical tickets and identify systemic process improvements.")}`} className="rounded border border-ai/40 px-2 py-1 text-[13px] text-ai hover:bg-ai/10">Ask the Vulnerability Management agent</Link>} />
      <StatGrid>
        <Stat label="Open" value={open.length} />
        <Stat label="Overdue (past SLA)" value={overdue.length} tone="bad" href="/operations/vulnerabilities?overdue=1" />
        <Stat label="SLA compliance (closed)" value={closed.length ? `${Math.round((onTime.length / closed.length) * 100)}%` : "—"} sub={`${onTime.length}/${closed.length} on time`} />
        <Stat label="KEV open" value={open.filter((v) => v.kev).length} tone="warn" />
        <Stat label="Reopened" value={vulns.filter((v) => v.reopenedCount > 0).length} sub="recurrence signal" />
        <Stat label="Risk exceptions" value={vulns.filter((v) => v.status === "RISK_EXCEPTION").length} href="/governance/risk-acceptance" />
      </StatGrid>
      <div className="grid gap-3 lg:grid-cols-3">
        <Card title="SLA compliance by month" subtitle="% closed within SLA"><LineViz data={trend} x="month" series={[{ key: "withinSla", label: "% within SLA" }]} height={200} yDomain={[0, 100]} /></Card>
        <Card title="Remediation performance by team" subtitle="Click a bar to filter"><BarViz data={byTeam} x="team" series={[{ key: "withinSla", label: "% within SLA" }, { key: "overdue", label: "Overdue open" }]} height={200} /></Card>
        <Card title="Aging of open vulnerabilities" subtitle="Days since detection"><BarViz data={aging} x="bucket" series={[{ key: "open", label: "Open" }]} height={200} /></Card>
        <Card title="Root causes of delays" subtitle="Late or overdue tickets by root cause"><BarViz data={rootCauses} x="cause" layout="vertical" series={[{ key: "late", label: "Late/overdue" }]} height={200} /></Card>
        <Card title="Recurring findings" subtitle="Same weakness recurring across assets">
          <ul className="divide-y text-[13px]">{recurringRows.map(([k, n]) => <li key={k} className="flex justify-between py-1"><span className="font-mono text-[12px]">{k}</span><span className="tabular">{n}×</span></li>)}</ul>
        </Card>
        <Card title="Bottlenecks" subtitle="Teams with most overdue and slowest MTTR">
          <ul className="divide-y text-[13px]">{[...byTeam].sort((a, b) => b.overdue - a.overdue).slice(0, 6).map((t) => <li key={t.team} className="flex justify-between py-1"><Link className="text-accent" href={t.href}>{t.team}</Link><span className="tabular text-muted">{t.overdue} overdue · MTTR {t.mttr ?? "—"} d</span></li>)}</ul>
        </Card>
      </div>
      <Card title={`Vulnerabilities${sp.overdue ? " · overdue only" : ""}${sp.team ? ` · team ${sp.team}` : ""}${sp.severity ? ` · open ${sp.severity}` : ""}`} actions={(sp.overdue || sp.team || sp.severity) ? <Link className="text-[13px] text-accent" href="/operations/vulnerabilities">Clear filter</Link> : null}>
        <DataTable exportName="vulnerabilities" rows={rows.map((v) => ({
          code: v.code, title: v.title, cve: v.cve, severity: v.severity, cvss: v.cvss, epss: v.epss, kev: v.kev, priority: v.priorityScore, asset: v.asset.code, team: v.department.code,
          status: v.status, sla: v.slaDueAt.toISOString(), overdue: OPEN.includes(v.status) && v.slaDueAt < now ? "OVERDUE" : null, jira: v.jiraKey, rootCause: v.rootCause, _href: `/operations/vulnerabilities/${v.code}`,
        }))} columns={[
          { key: "code", label: "ID", type: "mono", link: "_href" }, { key: "title", label: "Title" }, { key: "cve", label: "CVE", type: "mono" }, { key: "severity", label: "Severity", type: "badge", filter: true },
          { key: "cvss", label: "CVSS", type: "number" }, { key: "epss", label: "EPSS", type: "number" }, { key: "kev", label: "KEV", type: "bool" }, { key: "priority", label: "Priority", type: "number" },
          { key: "asset", label: "Asset", type: "mono" }, { key: "team", label: "Team", filter: true }, { key: "status", label: "Status", type: "badge", filter: true }, { key: "sla", label: "SLA due", type: "date" },
          { key: "overdue", label: "SLA", type: "badge", filter: true }, { key: "jira", label: "Jira", type: "mono" }, { key: "rootCause", label: "Root cause", filter: true },
        ]} />
      </Card>
      {can(user, "vuln:write") && (
        <Card title="Import findings (CSV)" subtitle="Header: title,cve,cvss,epss,kev,severity,assetCode,jiraKey. SLA due date is set from the SLA policy.">
          <ActionForm action={importVulns} submit="Import">
            <label className={label} htmlFor="file">CSV file (max 2 MB, 1,000 rows)</label>
            <input id="file" name="file" type="file" accept=".csv,text/csv" className={input} required />
          </ActionForm>
        </Card>
      )}
    </div>
  );
}
