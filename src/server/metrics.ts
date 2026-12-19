// KPI engine. Every executive number is computed from database rows here;
// nothing on the dashboard is hardcoded.
import type { PrismaClient } from "@/generated/prisma/client";
import { rating } from "../lib/riskmath";

export interface Kpi {
  key: string; label: string; value: number; display: string; unit: string; target: number; targetDisplay: string;
  betterWhen: "higher" | "lower"; source: string; href: string;
}

const OPEN_VULN = ["OPEN", "IN_PROGRESS", "REOPENED"];
const OPEN_FINDING = ["OPEN", "IN_PROGRESS"];

export async function computeKpis(db: PrismaClient, now = new Date()): Promise<Kpi[]> {
  const [openRisks, critFindings, overdueVulns, cellGroups, obligations, maturity, products, openAudit, budget] = await Promise.all([
    db.risk.findMany({ where: { status: { not: "CLOSED" } }, select: { residualScore: true } }),
    db.finding.count({ where: { severity: "CRITICAL", status: { in: OPEN_FINDING } } }),
    db.vulnerability.count({ where: { status: { in: OPEN_VULN }, slaDueAt: { lt: now } } }),
    db.coverageCell.groupBy({ by: ["status"], _count: { _all: true } }),
    db.regulatoryObligation.groupBy({ by: ["status"], _count: { _all: true } }),
    latestMaturity(db),
    db.securityProduct.findMany({ select: { purchasedLicenses: true, usedLicenses: true } }),
    db.auditFinding.count({ where: { status: { not: "CLOSED" } } }),
    db.budgetLine.aggregate({ where: { fiscalYear: now.getUTCFullYear() }, _sum: { plannedPhp: true, actualPhp: true } }),
  ]);

  const avgResidual = openRisks.length ? openRisks.reduce((s, r) => s + r.residualScore, 0) / openRisks.length : 0;
  const critRisks = openRisks.filter((r) => r.residualScore >= 20).length;
  const cnt = (s: string) => cellGroups.find((g) => g.status === s)?._count._all ?? 0;
  const applicable = cnt("GREEN") + cnt("AMBER") + cnt("RED") + cnt("BLUE");
  const coverage = applicable ? (cnt("GREEN") / applicable) * 100 : 0;
  const oblTotal = obligations.reduce((s, g) => s + g._count._all, 0);
  const compliant = obligations.find((g) => g.status === "COMPLIANT")?._count._all ?? 0;
  const lic = products.filter((p) => p.purchasedLicenses > 0);
  const util = lic.length ? (lic.reduce((s, p) => s + p.usedLicenses, 0) / lic.reduce((s, p) => s + p.purchasedLicenses, 0)) * 100 : 0;
  const planned = Number(budget._sum.plannedPhp ?? 0), actual = Number(budget._sum.actualPhp ?? 0);
  const budgetPct = planned ? (actual / planned) * 100 : 0;
  const pct = (n: number) => `${n.toFixed(1)}%`;

  return [
    { key: "risk_rating", label: "Enterprise risk rating", value: avgResidual, display: `${rating(Math.round(avgResidual))} (${avgResidual.toFixed(1)})`, unit: "avg residual /25", target: 8, targetDisplay: "≤ 8 (MEDIUM)", betterWhen: "lower", source: "Risk register", href: "/executive/enterprise-risk" },
    { key: "critical_risks", label: "Critical open risks", value: critRisks, display: String(critRisks), unit: "risks", target: 3, targetDisplay: "≤ 3", betterWhen: "lower", source: "Risk register (residual ≥ 20)", href: "/governance/risk-register?minResidual=20" },
    { key: "critical_findings", label: "Critical security findings", value: critFindings, display: String(critFindings), unit: "findings", target: 0, targetDisplay: "0", betterWhen: "lower", source: "Gap analysis findings", href: "/management/gap-analysis?severity=CRITICAL" },
    { key: "overdue_vulns", label: "Overdue vulnerabilities", value: overdueVulns, display: String(overdueVulns), unit: "past SLA", target: 20, targetDisplay: "≤ 20", betterWhen: "lower", source: "Vulnerability records vs SLA policy", href: "/operations/vulnerabilities?overdue=1" },
    { key: "control_coverage", label: "Security control coverage", value: coverage, display: pct(coverage), unit: `verified; ${cnt("BLUE")} cells unknown`, target: 85, targetDisplay: "≥ 85%", betterWhen: "higher", source: "Coverage matrix (N/A excluded)", href: "/management/coverage-matrix" },
    { key: "compliance", label: "Compliance assessment status", value: oblTotal ? (compliant / oblTotal) * 100 : 0, display: pct(oblTotal ? (compliant / oblTotal) * 100 : 0), unit: `${compliant}/${oblTotal} obligations compliant`, target: 90, targetDisplay: "≥ 90%", betterWhen: "higher", source: "Regulatory obligations", href: "/governance/compliance" },
    { key: "maturity", label: "Security maturity", value: maturity, display: maturity.toFixed(2), unit: "internal 0–5 scale", target: 4, targetDisplay: "4.0", betterWhen: "higher", source: "Maturity assessments (latest)", href: "/executive/maturity" },
    { key: "tool_utilization", label: "Security tool utilisation", value: util, display: pct(util), unit: "licences used", target: 85, targetDisplay: "≥ 85%", betterWhen: "higher", source: "Security tool inventory", href: "/management/tools" },
    { key: "open_audit", label: "Open audit findings", value: openAudit, display: String(openAudit), unit: "findings", target: 15, targetDisplay: "≤ 15", betterWhen: "lower", source: "Audit management", href: "/governance/audit" },
    { key: "budget_util", label: "Security budget utilisation", value: budgetPct, display: pct(budgetPct), unit: `FY${now.getUTCFullYear()} actual vs plan`, target: 95, targetDisplay: "90–100%", betterWhen: "higher", source: "Budget lines (PHP)", href: "/management/budget" },
  ];
}

async function latestMaturity(db: PrismaClient) {
  const rows = await db.maturityAssessment.findMany({ where: { departmentId: null }, orderBy: { assessedAt: "desc" } });
  const latest = new Map<string, number | null>();
  for (const r of rows) if (!latest.has(r.domain)) latest.set(r.domain, r.current);
  const known = [...latest.values()].filter((v): v is number => v !== null);
  return known.length ? known.reduce((a, b) => a + b, 0) / known.length : 0;
}

export async function kpisWithHistory(db: PrismaClient, now = new Date()) {
  const kpis = await computeKpis(db, now);
  const prevPeriod = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  const snaps = await db.metricSnapshot.findMany({ where: { departmentId: null, metric: { in: kpis.map((k) => k.key) } }, orderBy: { period: "asc" } });
  const latestSnap = snaps.length ? snaps[snaps.length - 1].period : null;
  return kpis.map((k) => {
    const series = snaps.filter((s) => s.metric === k.key).map((s) => ({ period: s.period.toISOString().slice(0, 7), value: s.value }));
    const prev = snaps.find((s) => s.metric === k.key && s.period.getTime() === prevPeriod.getTime())?.value ?? null;
    return { ...k, previous: prev, series, freshness: now.toISOString(), snapshotAsOf: latestSnap?.toISOString() ?? null };
  });
}
