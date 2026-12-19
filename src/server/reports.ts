// Executive report generator. Content is composed from database records; every
// number is traceable to a table. Reports start as DRAFT and need approval by a
// different person (report:approve) before distribution.
import type { PrismaClient } from "@/generated/prisma/client";
import { kpisWithHistory } from "./metrics";
import { composeBriefing, dashboardData } from "./dashboard";
import { financials } from "./investment";
import type { ExportDoc, ExportTable } from "./export";

export const REPORT_TYPES: Record<string, string> = {
  MONTHLY_CISO: "Monthly CISO report", QUARTERLY_BOARD: "Quarterly board report", ENTERPRISE_RISK: "Enterprise risk report", MATURITY: "Security maturity report",
  REGULATORY_READINESS: "Regulatory readiness report", INVESTMENT: "Security investment proposals", VULN_MGMT: "Vulnerability management report",
  TOOL_EFFECTIVENESS: "Security tool effectiveness report", INCIDENT_SUMMARY: "Incident summary", ANNUAL_STRATEGY: "Annual cybersecurity strategy",
};

const php = (n: number) => new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", maximumFractionDigits: 0 }).format(n);
export interface ReportContent { sections: { title: string; body: string }[]; tables: ExportTable[]; generatedAt: string; method: string }

export async function generateReport(db: PrismaClient, type: string, now = new Date()): Promise<ReportContent> {
  const [kpis, brief, d, risks, findings, obligations, incidents, invs, vulns] = await Promise.all([
    kpisWithHistory(db, now), composeBriefing(db, now), dashboardData(db, now),
    db.risk.findMany({ where: { status: { not: "CLOSED" } }, include: { owner: true }, orderBy: { residualScore: "desc" } }),
    db.finding.findMany({ where: { status: { in: ["OPEN", "IN_PROGRESS"] } }, include: { businessService: true } }),
    db.regulatoryObligation.findMany(), db.incident.findMany({ orderBy: { detectedAt: "desc" } }), db.investment.findMany(),
    db.vulnerability.findMany({ where: { status: { in: ["OPEN", "IN_PROGRESS", "REOPENED"] } }, include: { asset: { include: { businessService: true } } } }),
  ]);
  const k = (key: string) => kpis.find((x) => x.key === key)!;
  const critRisks = risks.filter((r) => r.residualScore >= 20);
  const ale = invs.map((i) => financials(i).cases?.find((c) => c.case === "base")?.aleBefore ?? 0).reduce((a, b) => a + b, 0);
  const custServices = new Set(findings.filter((f) => ["CRITICAL", "HIGH"].includes(f.severity) && f.businessService && f.businessService.criticality >= 4).map((f) => f.businessService!.name));
  const nonCompliant = obligations.filter((o) => o.status !== "COMPLIANT");
  const overdueVulns = vulns.filter((v) => v.slaDueAt < now);
  const bspIncidents = incidents.filter((i) => i.reportableToBsp);
  const failedBcp = await db.bcpPlan.count({ where: { testResult: { in: ["FAILED", "PARTIAL", "NOT_TESTED"] } } });
  const decisions = brief.sections.find((s) => s.key === "decisions")!.items;

  const summary = `${k("risk_rating").label}: ${k("risk_rating").display}. ${k("critical_risks").display} critical open risks, ${k("critical_findings").display} critical findings, ${k("overdue_vulns").display} vulnerabilities past SLA. Verified control coverage ${k("control_coverage").display} (target ${k("control_coverage").targetDisplay}); compliance ${k("compliance").display} of tracked obligations; maturity ${k("maturity").display} on the internal 0–5 scale.`;
  const translation = [
    { title: "Financial exposure", body: ale ? `Annualised loss expectancy across proposals with complete inputs: ${php(ale)} per year (base case). Proposals without SLE/ARO inputs are excluded rather than estimated.` : "No proposal has complete financial inputs; exposure is not estimated." },
    { title: "Customer impact", body: custServices.size ? `High-severity gaps affect customer-facing critical services: ${[...custServices].join(", ")}.` : "No critical or high gaps on customer-facing critical services." },
    { title: "Regulatory exposure", body: `${nonCompliant.length} of ${obligations.length} tracked BSP MORB / RA 10173 obligations are not fully compliant; ${obligations.filter((o) => o.evidenceStatus !== "AVAILABLE").length} lack current evidence. ${bspIncidents.length} incidents were flagged as potentially reportable to BSP.` },
    { title: "Operational disruption", body: `${failedBcp} business continuity plans failed, partially passed or were never tested. ${overdueVulns.filter((v) => v.asset.criticality >= 4).length} overdue vulnerabilities sit on high-criticality assets.` },
    { title: "Reputational impact", body: `${incidents.filter((i) => i.status !== "CLOSED").length} incidents remain open; ${findings.filter((f) => f.domain === "Data Protection" || f.domain === "Data Privacy").length} open findings concern customer data protection.` },
    { title: "Management decisions", body: decisions.length ? decisions.map((x) => `• ${x.text} [${x.refs.map((r) => r.label).join(", ")}]`).join("\n") : "No pending decisions." },
  ];
  const topRiskTable: ExportTable = { title: "Top risks", columns: ["ID", "Risk", "Residual", "Target", "Owner", "Treatment"], rows: risks.slice(0, 10).map((r) => [r.code, r.title, r.residualScore, r.targetScore, r.owner.name, r.treatment]) };
  const kpiTable: ExportTable = { title: "Key indicators", columns: ["Indicator", "Current", "Previous", "Target", "Source"], rows: kpis.map((x) => [x.label, x.display, x.previous === null ? "n/a" : Number(x.previous.toFixed(1)), x.targetDisplay, x.source]) };

  const specific: Record<string, () => { sections: ReportContent["sections"]; tables: ExportTable[] }> = {
    MONTHLY_CISO: () => ({ sections: brief.sections.map((s) => ({ title: s.title, body: s.items.map((i) => `• ${i.text} [${i.refs.map((r) => r.label).join(", ")}]`).join("\n") || "Nothing recorded." })), tables: [kpiTable, topRiskTable] }),
    QUARTERLY_BOARD: () => ({ sections: [{ title: "Risks to present to the board", body: critRisks.slice(0, 5).map((r) => `• ${r.title} (residual ${r.residualScore}, target ${r.targetScore}, owner ${r.owner.name}) [${r.code}]`).join("\n") || "No critical risks." }], tables: [kpiTable, topRiskTable] }),
    ENTERPRISE_RISK: () => ({ sections: [{ title: "Risk profile", body: `${risks.length} open risks; ${critRisks.length} critical; ${risks.filter((r) => r.residualScore > r.targetScore).length} above target; ${risks.filter((r) => r.controlEffectiveness === "INEFFECTIVE").length} with ineffective controls.` }], tables: [topRiskTable] }),
    MATURITY: () => ({ sections: [{ title: "Maturity by NIST CSF 2.0 function (internal scale, not an official NIST score)", body: d.csf.map((c) => `• ${c.fn}: ${c.current ?? "Unknown"} → target ${c.target}${c.unknown ? ` (${c.unknown} domain(s) unknown)` : ""}`).join("\n") }], tables: [{ title: "Department maturity", columns: ["Department", "Current", "Target"], rows: d.byDept.map((x) => [x.dept, x.current ?? "Unknown", x.target]) }] }),
    REGULATORY_READINESS: () => ({ sections: [{ title: "Obligations not fully compliant", body: nonCompliant.map((o) => `• ${o.title} (${o.citation}): ${o.status}, evidence ${o.evidenceStatus}`).join("\n") }], tables: [{ title: "Obligations", columns: ["ID", "Obligation", "Citation", "Status", "Evidence"], rows: obligations.map((o) => [o.code, o.title, o.citation, o.status, o.evidenceStatus]) }] }),
    INVESTMENT: () => ({ sections: invs.map((i) => { const f = financials(i); const b = f.cases?.find((c) => c.case === "base"); return { title: `${i.code} · ${i.title}`, body: `${php(Number(i.amountPhp))}, ${i.status}. ${b ? `ROSI ${(b.rosi * 100).toFixed(0)}%, risk reduction ${php(b.riskReduction)}/yr.` : `Inputs missing: ${f.missing.join(", ")}.`}` }; }), tables: [] }),
    VULN_MGMT: () => ({ sections: [{ title: "SLA performance", body: d.sla.map((s) => `• ${s.team}: ${s.withinSla}% within SLA, ${s.overdueOpen} overdue open`).join("\n") }], tables: [{ title: "Overdue vulnerabilities (top 30 by priority)", columns: ["ID", "Title", "Severity", "Asset", "SLA due"], rows: overdueVulns.sort((a, b) => b.priorityScore - a.priorityScore).slice(0, 30).map((v) => [v.code, v.title, v.severity, v.asset.code, v.slaDueAt.toISOString().slice(0, 10)]) }] }),
    TOOL_EFFECTIVENESS: () => ({ sections: [{ title: "Recommendations", body: d.tools.map((t) => `• ${t.name}: effectiveness ${t.effectiveness}, licences used ${t.utilisation ?? "n/a"}%, ${t.recommendation ?? "no recommendation"}`).join("\n") }], tables: [{ title: "Tools", columns: ["Tool", "Effectiveness", "Licences used %", "Recommendation"], rows: d.tools.map((t) => [t.name, t.effectiveness, t.utilisation ?? "", t.recommendation ?? ""]) }] }),
    INCIDENT_SUMMARY: () => ({ sections: [{ title: "Incidents", body: incidents.slice(0, 12).map((i) => `• ${i.code} ${i.title}: ${i.severity}, ${i.status}${i.reportableToBsp ? ", BSP-reportable" : ""}`).join("\n") }], tables: [{ title: "Incident log", columns: ["ID", "Title", "Category", "Severity", "Status", "Detected"], rows: incidents.map((i) => [i.code, i.title, i.category, i.severity, i.status, i.detectedAt.toISOString().slice(0, 10)]) }] }),
    ANNUAL_STRATEGY: () => ({ sections: [{ title: "Roadmap themes", body: d.roadmapProgress.map((r) => `• ${r.theme}: ${r.items} initiatives, ${r.progress}% average progress, ${r.atRisk} at risk`).join("\n") }, { title: "Priorities", body: critRisks.slice(0, 5).map((r) => `• Reduce ${r.title} from ${r.residualScore} to ${r.targetScore} [${r.code}]`).join("\n") }], tables: [kpiTable] }),
  };
  const s = (specific[type] ?? specific.MONTHLY_CISO)();
  return { sections: [{ title: "Executive summary", body: summary }, ...s.sections, ...translation], tables: s.tables, generatedAt: now.toISOString(), method: "Composed from database records by documented rules; record IDs in brackets." };
}

export function toExportDoc(r: { title: string; code: string; status: string; reportType: string; createdAt: Date; content: unknown; createdBy?: { name: string } | null; approvedBy?: { name: string } | null }): ExportDoc {
  const c = r.content as ReportContent;
  const status = r.status === "APPROVED" ? `APPROVED by ${r.approvedBy?.name ?? "approver"}` : `${r.status} - NOT APPROVED FOR DISTRIBUTION`;
  return { title: r.title, subtitle: `${r.code} · ${REPORT_TYPES[r.reportType] ?? r.reportType} · generated ${c.generatedAt.slice(0, 10)}${r.createdBy ? ` by ${r.createdBy.name}` : ""}`, status, sections: c.sections, tables: c.tables };
}
