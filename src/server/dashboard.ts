// Data for the executive dashboard charts and the evidence-backed briefing.
// Everything is a query over seeded records; nothing is hardcoded.
import type { PrismaClient } from "@/generated/prisma/client";
import { kpisWithHistory } from "./metrics";

// Internal mapping of maturity domains to NIST CSF 2.0 functions. The scores are
// on the platform's own 0–5 scale and are NOT official NIST scores.
export const CSF_MAP: Record<string, string[]> = {
  Govern: ["Governance", "Risk Management", "Third-Party Risk", "Security Culture"],
  Identify: ["Asset Management", "Vulnerability Management"],
  Protect: ["Identity and Access", "Data Protection", "Application Security", "Cloud Security", "AI Security"],
  Detect: ["Security Operations"],
  Respond: ["Incident Response"],
  Recover: ["Resilience"],
};

export async function latestMaturityByDomain(db: PrismaClient) {
  const rows = await db.maturityAssessment.findMany({ where: { departmentId: null }, orderBy: { assessedAt: "desc" } });
  const latest = new Map<string, (typeof rows)[number]>();
  for (const r of rows) if (!latest.has(r.domain)) latest.set(r.domain, r);
  return { latest, all: rows };
}

const OPEN_VULN = ["OPEN", "IN_PROGRESS", "REOPENED"];
const monthKey = (d: Date) => d.toISOString().slice(0, 7);

export async function dashboardData(db: PrismaClient, now = new Date()) {
  const fy = now.getUTCFullYear();
  const start = new Date(Date.UTC(fy, now.getUTCMonth() - 11, 1));
  const [kpis, risks, maturity, deptMaturity, vulns, cells, caps, obligations, products, budget, services, roadmap] = await Promise.all([
    kpisWithHistory(db, now),
    db.risk.findMany({ where: { status: { not: "CLOSED" } }, include: { owner: true, businessService: true }, orderBy: { residualScore: "desc" } }),
    latestMaturityByDomain(db),
    db.maturityAssessment.findMany({ where: { departmentId: { not: null } }, include: { department: true } }),
    db.vulnerability.findMany({ where: { detectedAt: { gte: start } }, select: { detectedAt: true, remediatedAt: true, slaDueAt: true, status: true, department: { select: { code: true, name: true } } } }),
    db.coverageCell.groupBy({ by: ["capabilityId", "status"], _count: { _all: true } }),
    db.securityCapability.findMany({ orderBy: { ordinal: "asc" } }),
    db.regulatoryObligation.findMany(),
    db.securityProduct.findMany({ orderBy: { effectiveness: "desc" } }),
    db.budgetLine.groupBy({ by: ["category"], where: { fiscalYear: fy }, _sum: { plannedPhp: true, actualPhp: true } }),
    db.businessService.findMany({ include: { findings: { where: { status: { in: ["OPEN", "IN_PROGRESS"] } }, select: { severity: true } } } }),
    db.roadmapItem.findMany(),
  ]);

  // 1. Heatmap: residual likelihood × impact counts.
  const heat: number[][] = Array.from({ length: 5 }, () => Array(5).fill(0));
  for (const r of risks) heat[r.residualLikelihood - 1][r.residualImpact - 1]++;

  // 2. CSF radar.
  const csf = Object.entries(CSF_MAP).map(([fn, domains]) => {
    const rs = domains.map((d) => maturity.latest.get(d)).filter(Boolean);
    const known = rs.filter((r) => r!.current !== null);
    return {
      fn, current: known.length ? +(known.reduce((s, r) => s + r!.current!, 0) / known.length).toFixed(2) : null,
      target: rs.length ? +(rs.reduce((s, r) => s + r!.target, 0) / rs.length).toFixed(2) : null,
      unknown: rs.length - known.length,
    };
  });

  // 3. Maturity by department.
  const byDept = deptMaturity.map((m) => ({ dept: m.department!.code, current: m.current, target: m.target, href: `/executive/maturity?dept=${m.department!.code}` }));

  // 4. Vulnerability trend (opened vs remediated per month).
  const months: string[] = [];
  for (let i = 11; i >= 0; i--) months.push(monthKey(new Date(Date.UTC(fy, now.getUTCMonth() - i, 1))));
  const vulnTrend = months.map((m) => ({
    month: m,
    opened: vulns.filter((v) => monthKey(v.detectedAt) === m).length,
    remediated: vulns.filter((v) => v.remediatedAt && monthKey(v.remediatedAt) === m).length,
  }));

  // 5. Coverage by capability.
  const coverage = caps.map((c) => {
    const n = (s: string) => cells.find((g) => g.capabilityId === c.id && g.status === s)?._count._all ?? 0;
    return { capability: c.name, verified: n("GREEN"), partial: n("AMBER"), missing: n("RED"), unknown: n("BLUE"), na: n("GRAY"), href: `/management/coverage-matrix?cap=${c.key}` };
  });

  // 6. Compliance matrix: source × status.
  const sources = [...new Set(obligations.map((o) => o.source))];
  const statuses = ["COMPLIANT", "PARTIAL", "NON_COMPLIANT", "NOT_ASSESSED"];
  const complianceMatrix = sources.map((s) => ({ source: s, ...Object.fromEntries(statuses.map((st) => [st, obligations.filter((o) => o.source === s && o.status === st).length])), missingEvidence: obligations.filter((o) => o.source === s && o.evidenceStatus !== "AVAILABLE").length }));

  // 7. Tool effectiveness.
  const tools = products.map((p) => ({ name: p.name, effectiveness: p.effectiveness, utilisation: p.purchasedLicenses ? Math.round((p.usedLicenses / p.purchasedLicenses) * 100) : null, recommendation: p.recommendation, href: `/management/tools/${p.code}` }));

  // 8. Budget.
  const budgetDist = budget.map((b) => ({ category: b.category.replaceAll("_", " "), planned: Number(b._sum.plannedPhp ?? 0), actual: Number(b._sum.actualPhp ?? 0), href: "/management/budget" }));

  // 9. Top risks.
  const topRisks = risks.slice(0, 10).map((r) => ({ code: r.code, title: r.title, residual: r.residualScore, inherent: r.inherentScore, target: r.targetScore, owner: r.owner.name, service: r.businessService?.name ?? null, treatment: r.treatment }));

  // 10. Services with gaps.
  const serviceGaps = services.map((s) => ({ service: s.name, code: s.code, critical: s.findings.filter((f) => f.severity === "CRITICAL").length, high: s.findings.filter((f) => f.severity === "HIGH").length, other: s.findings.filter((f) => !["CRITICAL", "HIGH"].includes(f.severity)).length, href: `/management/gap-analysis?service=${s.code}` }))
    .filter((s) => s.critical + s.high + s.other > 0).sort((a, b) => b.critical * 100 + b.high - (a.critical * 100 + a.high)).slice(0, 10);

  // 11. SLA performance by remediating team (closed in window: on time vs late; open: overdue).
  const teams = [...new Set(vulns.map((v) => v.department.code))];
  const sla = teams.map((t) => {
    const vs = vulns.filter((v) => v.department.code === t);
    const closed = vs.filter((v) => v.remediatedAt);
    const onTime = closed.filter((v) => v.remediatedAt! <= v.slaDueAt).length;
    const overdueOpen = vs.filter((v) => OPEN_VULN.includes(v.status) && v.slaDueAt < now).length;
    return { team: t, withinSla: closed.length ? Math.round((onTime / closed.length) * 100) : 0, closed: closed.length, overdueOpen, href: `/operations/vulnerabilities?team=${t}` };
  }).sort((a, b) => a.withinSla - b.withinSla);

  // 12. Roadmap progress by theme.
  const themes = [...new Set(roadmap.map((r) => r.theme))];
  const roadmapProgress = themes.map((t) => {
    const items = roadmap.filter((r) => r.theme === t);
    return { theme: t, progress: Math.round(items.reduce((s, r) => s + r.progress, 0) / items.length), items: items.length, atRisk: items.filter((r) => r.status === "AT_RISK").length, href: `/management/roadmap?theme=${t}` };
  });

  return { kpis, heat, csf, byDept, vulnTrend, coverage, complianceMatrix, statuses, tools, budgetDist, topRisks, serviceGaps, sla, roadmapProgress };
}

export interface BriefingItem { text: string; refs: { label: string; href: string }[] }
export interface Briefing { generatedAt: string; method: string; sections: { key: string; title: string; items: BriefingItem[] }[] }

/**
 * Evidence-backed briefing composed from database records by explicit rules.
 * Each bullet carries the record codes it is based on. (The "Ask the AI Deputy
 * CISO" action on the dashboard runs the agent for a model-written briefing.)
 */
export async function composeBriefing(db: PrismaClient, now = new Date()): Promise<Briefing> {
  const [kpis, critFindings, kevOverdue, expiredAcc, pendingAcc, reportsInReview, agentPending, investments, risks] = await Promise.all([
    kpisWithHistory(db, now),
    db.finding.findMany({ where: { severity: "CRITICAL", status: { in: ["OPEN", "IN_PROGRESS"] } }, orderBy: { dueDate: "asc" }, take: 5, include: { businessService: true } }),
    db.vulnerability.findMany({ where: { kev: true, status: { in: OPEN_VULN }, slaDueAt: { lt: now } }, orderBy: { slaDueAt: "asc" }, take: 5, include: { asset: true } }),
    db.riskAcceptance.findMany({ where: { OR: [{ status: "EXPIRED" }, { status: { in: ["APPROVED", "PERIODIC_REVIEW"] }, expiresAt: { lt: now } }] } }),
    db.riskAcceptance.findMany({ where: { status: { in: ["SUBMITTED", "SECURITY_REVIEW", "RISK_REVIEW", "BUSINESS_APPROVAL"] } } }),
    db.report.findMany({ where: { status: "IN_REVIEW" } }),
    db.agentFinding.count({ where: { approvalStatus: "PENDING" } }),
    db.investment.findMany({ where: { status: { in: ["PROPOSED", "IN_REVIEW"] } } }),
    db.risk.findMany({ where: { status: { not: "CLOSED" } }, include: { history: { orderBy: { createdAt: "asc" }, take: 1 } } }),
  ]);

  const r = (label: string, href: string) => ({ label, href });
  const attention: BriefingItem[] = [
    ...critFindings.map((f) => ({ text: `Critical finding: ${f.title}${f.businessService ? ` (${f.businessService.name})` : ""}, due ${f.dueDate.toISOString().slice(0, 10)}${f.verification === "EVIDENCE_GAP" ? "; evidence gap, not yet verified" : ""}.`, refs: [r(f.code, `/management/gap-analysis/${f.code}`)] })),
    ...(kevOverdue.length ? [{ text: `${kevOverdue.length} known-exploited (KEV) vulnerabilities are past SLA.`, refs: kevOverdue.map((v) => r(v.code, `/operations/vulnerabilities/${v.code}`)) }] : []),
    ...(expiredAcc.length ? [{ text: `${expiredAcc.length} risk acceptances have expired and need renewal or remediation.`, refs: expiredAcc.map((a) => r(a.code, `/governance/risk-acceptance/${a.code}`)) }] : []),
  ];

  const changed: BriefingItem[] = kpis.filter((k) => k.previous !== null && fmt(k.previous) !== fmt(k.value)).map((k) => {
    const up = k.value > (k.previous ?? 0);
    const better = (up && k.betterWhen === "higher") || (!up && k.betterWhen === "lower");
    return { text: `${k.label} moved from ${fmt(k.previous!)} to ${fmt(k.value)} (${better ? "improved" : "worsened"}; target ${k.targetDisplay}).`, refs: [r(`KPI ${k.key}`, k.href)] };
  });

  const deltas = risks.filter((x) => x.history[0]).map((x) => ({ x, d: x.residualScore - x.history[0].residualScore, since: x.history[0].createdAt }));
  const up = deltas.filter((d) => d.d > 0).sort((a, b) => b.d - a.d).slice(0, 5);
  const down = deltas.filter((d) => d.d < 0).sort((a, b) => a.d - b.d).slice(0, 5);
  const riskLine = (d: (typeof deltas)[number]) => ({ text: `${d.x.title}: residual ${d.x.residualScore - d.d} → ${d.x.residualScore} since ${d.since.toISOString().slice(0, 10)}.`, refs: [r(d.x.code, `/governance/risk-register/${d.x.code}`)] });

  const decisions: BriefingItem[] = [
    ...pendingAcc.map((a) => ({ text: `Risk acceptance ${a.code} is at ${a.status.replaceAll("_", " ").toLowerCase()} (expires ${a.expiresAt.toISOString().slice(0, 10)}).`, refs: [r(a.code, `/governance/risk-acceptance/${a.code}`)] })),
    ...reportsInReview.map((x) => ({ text: `Report "${x.title}" is waiting for approval before distribution.`, refs: [r(x.code, `/intelligence/reports/${x.code}`)] })),
    ...(agentPending ? [{ text: `${agentPending} AI agent recommendations are waiting for human review.`, refs: [r("Agent Center", "/intelligence/agents")] }] : []),
  ];

  const invest: BriefingItem[] = investments.map((i) => ({
    text: `${i.title}: ${new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", maximumFractionDigits: 0 }).format(Number(i.amountPhp))} (${i.status.toLowerCase().replace("_", " ")})${i.slePhp === null || i.aroBefore === null ? "; ROSI cannot be computed until SLE and ARO inputs are provided" : ""}.`,
    refs: [r(i.code, `/management/investments/${i.code}`), ...(i.gapFindingCode ? [r(i.gapFindingCode, `/management/gap-analysis/${i.gapFindingCode}`)] : [])],
  }));

  return {
    generatedAt: now.toISOString(),
    method: "Composed from database records by documented rules; every line cites the records it is based on.",
    sections: [
      { key: "attention", title: "Requires immediate attention", items: attention },
      { key: "changed", title: "What changed since last period", items: changed },
      { key: "up", title: "Risks that increased", items: up.map(riskLine) },
      { key: "down", title: "Risks that decreased", items: down.map(riskLine) },
      { key: "decisions", title: "Decisions requiring CISO approval", items: decisions },
      { key: "invest", title: "Investments for consideration", items: invest },
    ],
  };
}

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

// ───────────── Executive overview (Vision UI layout) ─────────────
// Every number below is a query over seeded records. Each score carries its
// calculation, source, scope and computation time so the page can show them.

export interface ScoreDoc { calc: string; source: string; scope: string; asOf: string }
const DAY = 86_400_000;
const PENDING_ACCEPTANCE = ["SUBMITTED", "SECURITY_REVIEW", "RISK_REVIEW", "BUSINESS_APPROVAL"];
const SEV_INCIDENT: Record<string, string> = { SEV1: "CRITICAL", SEV2: "HIGH", SEV3: "MEDIUM", SEV4: "LOW" };

export async function executiveData(db: PrismaClient, now = new Date()) {
  const asOf = now.toISOString();
  const t30 = new Date(now.getTime() - 30 * DAY);
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1));
  const [kpis, critVulns, incidents, risks, closedVulns, tasks, acceptances, overdueAudit] = await Promise.all([
    kpisWithHistory(db, now),
    db.vulnerability.findMany({ where: { severity: "CRITICAL" }, select: { status: true, detectedAt: true, remediatedAt: true } }),
    db.incident.findMany({ orderBy: { detectedAt: "desc" }, include: { businessService: { select: { name: true } } } }),
    db.risk.findMany({ where: { status: { not: "CLOSED" } }, select: { residualScore: true, targetScore: true } }),
    db.vulnerability.findMany({ where: { remediatedAt: { gte: start } }, select: { remediatedAt: true, slaDueAt: true } }),
    db.remediationTask.findMany({ where: { status: { in: ["OPEN", "IN_PROGRESS"] }, dueDate: { lt: now } }, orderBy: { dueDate: "asc" }, include: { assignee: { select: { name: true } }, finding: { select: { code: true } } } }),
    db.riskAcceptance.findMany({ where: { status: { in: PENDING_ACCEPTANCE } }, orderBy: { createdAt: "asc" }, include: { risk: { select: { code: true, title: true } }, finding: { select: { code: true, title: true } } } }),
    db.auditFinding.count({ where: { status: { not: "CLOSED" }, dueDate: { lt: now } } }),
  ]);
  const k = (key: string) => kpis.find((x) => x.key === key)!;
  const coverage = k("control_coverage"), compliance = k("compliance"), maturity = k("maturity"), riskRating = k("risk_rating"), overdueVulns = k("overdue_vulns");

  // Overall security posture: an internal 0–100 index, not an external rating.
  const parts = [
    { label: "Control coverage (verified)", value: coverage.value, previous: coverage.previous, href: coverage.href },
    { label: "Regulatory compliance", value: compliance.value, previous: compliance.previous, href: compliance.href },
    { label: "Security maturity (÷5 ×100)", value: (maturity.value / 5) * 100, previous: maturity.previous === null ? null : (maturity.previous / 5) * 100, href: maturity.href },
  ];
  const posture = {
    value: parts.reduce((s, p) => s + p.value, 0) / parts.length,
    previous: parts.every((p) => p.previous !== null) ? parts.reduce((s, p) => s + p.previous!, 0) / parts.length : null,
    parts,
    doc: { calc: "Mean of three measures on a 0–100 scale: verified control coverage %, compliant obligations %, and average maturity ÷ 5 × 100. Previous value uses the same formula on last month's snapshots.", source: "Coverage matrix, regulatory obligations, maturity assessments", scope: "Whole bank, all business services (N/A coverage cells excluded)", asOf } satisfies ScoreDoc,
  };

  const openAt = (d: Date) => (v: { status: string; detectedAt: Date; remediatedAt: Date | null }) => v.detectedAt <= d && (!v.remediatedAt || v.remediatedAt > d) && v.status !== "RISK_EXCEPTION";
  const critNow = critVulns.filter((v) => ["OPEN", "IN_PROGRESS", "REOPENED"].includes(v.status)).length;
  const critPrev = critVulns.filter(openAt(t30)).length;

  const ACTIVE = ["OPEN", "CONTAINED"];
  const active = incidents.filter((i) => ACTIVE.includes(i.status));
  const activePrev = incidents.filter((i) => i.detectedAt <= t30 && (!i.resolvedAt || i.resolvedAt > t30)).length;

  const kpiCards = [
    { key: "posture", label: "Overall security posture", value: posture.value, display: `${posture.value.toFixed(1)}`, unit: "/ 100", previous: posture.previous, betterWhen: "higher" as const, href: "/executive/maturity", icon: "ShieldCheck", doc: posture.doc },
    { key: "critical_vulns", label: "Critical open vulnerabilities", value: critNow, display: String(critNow), unit: "open", previous: critPrev, betterWhen: "lower" as const, href: "/operations/vulnerabilities?severity=CRITICAL", icon: "Bug",
      doc: { calc: "Count of CRITICAL vulnerabilities with status OPEN, IN_PROGRESS or REOPENED. Previous = critical vulnerabilities detected and not yet remediated 30 days ago (from detection and remediation dates).", source: "Vulnerability records", scope: "All assets and remediating teams", asOf } },
    { key: "active_incidents", label: "Active security incidents", value: active.length, display: String(active.length), unit: `${active.filter((i) => i.severity === "SEV1").length} SEV1`, previous: activePrev, betterWhen: "lower" as const, href: "/operations/incidents", icon: "Siren",
      doc: { calc: "Count of incidents with status OPEN or CONTAINED. Previous = incidents detected and not yet resolved 30 days ago.", source: "Incident records", scope: "All business services", asOf } },
    { key: "compliance", label: "Regulatory compliance rate", value: compliance.value, display: `${compliance.value.toFixed(1)}%`, unit: compliance.unit, previous: compliance.previous, betterWhen: "higher" as const, href: compliance.href, icon: "Scale",
      doc: { calc: "Compliant obligations ÷ all regulatory obligations × 100. Previous value from last month's snapshot.", source: "Regulatory obligations (BSP MORB, RA 10173 and others in the register)", scope: "All obligations in the register", asOf } },
  ];

  // Risk exposure by residual band (≥20 critical, ≥12 high, ≥6 medium, else low).
  const band = (s: number) => (s >= 20 ? "CRITICAL" : s >= 12 ? "HIGH" : s >= 6 ? "MEDIUM" : "LOW");
  const exposure = {
    bands: ["CRITICAL", "HIGH", "MEDIUM", "LOW"].map((b) => ({ band: b, count: risks.filter((r) => band(r.residualScore) === b).length, href: `/governance/risk-register` })),
    total: risks.length,
    aboveTarget: risks.filter((r) => r.residualScore > r.targetScore).length,
    rating: riskRating,
    doc: { calc: "Open risks grouped by residual score (likelihood × impact): ≥20 critical, ≥12 high, ≥6 medium, otherwise low. Above target = residual score greater than the risk's target score.", source: "Risk register", scope: "Open and monitored risks", asOf } satisfies ScoreDoc,
  };

  const maturityGauge = { value: maturity.value, previous: maturity.previous, target: maturity.target, href: maturity.href,
    doc: { calc: "Average of the latest bank-wide maturity score per domain on the internal 0–5 scale; domains with insufficient evidence are excluded.", source: "Maturity assessments", scope: "Bank-wide domain assessments", asOf } satisfies ScoreDoc };

  // Incidents by severity, last 12 months.
  const recent12 = incidents.filter((i) => i.detectedAt >= start);
  const incidentsBySeverity = ["SEV1", "SEV2", "SEV3", "SEV4"].map((s) => ({
    severity: s, sev: SEV_INCIDENT[s], active: recent12.filter((i) => i.severity === s && ACTIVE.includes(i.status)).length,
    resolved: recent12.filter((i) => i.severity === s && !ACTIVE.includes(i.status)).length, href: `/operations/incidents?severity=${s}`,
  }));

  // SLA compliance trend: % of vulnerabilities remediated within SLA, by month of remediation.
  const months: string[] = [];
  for (let i = 11; i >= 0; i--) months.push(monthKey(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1))));
  const slaTrend = months.map((m) => {
    const vs = closedVulns.filter((v) => monthKey(v.remediatedAt!) === m);
    return { month: m, withinSla: vs.length ? Math.round((vs.filter((v) => v.remediatedAt! <= v.slaDueAt).length / vs.length) * 100) : null, remediated: vs.length };
  });

  const overdue = {
    tasks: tasks.slice(0, 6).map((t) => ({ code: t.code, title: t.title, due: t.dueDate.toISOString().slice(0, 10), daysLate: Math.floor((now.getTime() - t.dueDate.getTime()) / DAY), owner: t.assignee?.name ?? null, source: t.sourceType, href: t.finding ? `/management/gap-analysis/${t.finding.code}` : "/management/team" })),
    taskCount: tasks.length, vulns: overdueVulns.value, vulnHref: overdueVulns.href, audit: overdueAudit,
  };
  const pending = acceptances.map((a) => ({ code: a.code, status: a.status, subject: a.risk ? `${a.risk.code} ${a.risk.title}` : a.finding ? `${a.finding.code} ${a.finding.title}` : "—", expires: a.expiresAt.toISOString().slice(0, 10), href: `/governance/risk-acceptance/${a.code}` }));
  const events = incidents.slice(0, 7).map((i) => ({ code: i.code, title: i.title, severity: SEV_INCIDENT[i.severity] ?? i.severity, sev: i.severity, status: i.status, at: i.detectedAt.toISOString(), service: i.businessService?.name ?? null, bsp: i.reportableToBsp, href: `/operations/incidents?severity=${i.severity}` }));

  return { asOf, kpiCards, posture, exposure, maturityGauge, incidentsBySeverity, slaTrend, overdue, pending, events };
}
