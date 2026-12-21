/* eslint-disable @typescript-eslint/no-explicit-any */
// Agent tools. Every tool is read-only, checks the caller's permissions on the
// server, and returns compact JSON. Financial and risk maths are deterministic.
import type Anthropic from "@anthropic-ai/sdk";
import type { PrismaClient } from "@/generated/prisma/client";
import { can, allowedClassifications, type SessionUser, type Permission } from "@/lib/rbac";
import { scoreRisk, calcAleRosi } from "@/lib/riskmath";
import { retrieve, getSection, coreQuestion, type RetrievalMode, type AccessScope } from "../rag/retrieve";
import { wrapUntrusted } from "./guardrails";
import { tokenize } from "../rag/embed";

export interface ToolContext {
  db: PrismaClient; user: SessionUser; retrievalMode: RetrievalMode; now: Date;
  retrieved: Map<string, { sectionRef: string | null }>; // chunk ids seen this run (for the grounding check)
  records: Set<string>; // record codes seen this run
  failTools?: Set<string>; // fault injection for evaluation scenarios
}

interface ToolDef { name: string; description: string; perm?: Permission; input_schema: Anthropic.Tool.InputSchema; run: (input: any, ctx: ToolContext) => Promise<unknown> }

const str = (description: string, extra: object = {}) => ({ type: "string", description, ...extra });
const int = (description: string) => ({ type: "integer", description });
const schema = (props: Record<string, unknown>, required: string[] = []): Anthropic.Tool.InputSchema => ({ type: "object", properties: props, required, additionalProperties: false } as any);

export function accessScope(user: SessionUser): AccessScope {
  return { classifications: allowedClassifications(user), departmentIds: user.permissions.includes("scope:all") ? "ALL" : [user.departmentId] };
}

const note = (ctx: ToolContext, codes: string[]) => codes.forEach((c) => ctx.records.add(c));
const OPEN_VULN = ["OPEN", "IN_PROGRESS", "REOPENED"];

export const TOOLS: ToolDef[] = [
  {
    name: "search_regulations", perm: "kb:read",
    description: "Hybrid search over the citable regulatory corpus. Returns chunks with chunkId and sectionRef to cite. Use for every topic question about regulatory requirements, including when the user names an appendix by its subject rather than its number. Corpus: MORB Secs. 141-156 (risk management; Sec. 148 IT risk management, Sec. 149 business continuity), MORB App. 74 IT audit, App. 75 information security, App. 76 project management, development and change management, App. 77 IT operations, App. 78 IT outsourcing and vendor management, App. 79 electronic banking and payments, App. 103 outsourcing documents, App. 113 EMV card fraud liability shift; Data Privacy Act of 2012 (RA 10173) Secs. 1-45.",
    input_schema: schema({ query: str("Search query in plain words"), source: str("Optional filter", { enum: ["MORB", "DPA"] }) }, ["query"]),
    // v6: chunks are passed whole (max ~2,500 chars). The earlier 1,400-character cut hid the end of 80% of chunks,
    // including the two-hour BSP notification rule in MORB Sec. 148 (golden question R02).
    run: async ({ query, source }, ctx) => {
      const chunks = await retrieve(ctx.db, String(query).slice(0, 500), { k: 6, mode: ctx.retrievalMode, scope: accessScope(ctx.user), corpusOnly: true, sectionPrefix: source === "MORB" ? "MORB" : source === "DPA" ? "RA 10173" : undefined });
      chunks.forEach((c) => ctx.retrieved.set(c.chunkId, { sectionRef: c.sectionRef }));
      if (!chunks.length) return { results: [], note: "No matching provisions found in the corpus." };
      // v2 answerability gate: refuse to ground an answer on weakly related chunks.
      const strength = evidenceStrength(coreQuestion(String(query)), chunks.slice(0, 3).map((c) => `${c.sectionRef} ${c.heading} ${c.content}`).join(" "));
      if (ctx.retrievalMode === "hybrid" && strength.weak) return { results: [], weakMatch: true, note: `No provision in the corpus clearly addresses this (${Math.round(strength.overlap * 100)}% of key terms found${strength.afterCorpusDate ? "; the question refers to a period after the corpus date of 31 Dec 2023" : ""}). Say the information is not in your sources and state what evidence is needed.` };
      return { results: chunks.map((c) => ({ chunkId: c.chunkId, sectionRef: c.sectionRef, heading: c.heading, score: Number(c.score.toFixed(4)), text: wrapUntrusted(c.documentTitle, c.content.slice(0, 3000), c.flagged) })) };
    },
  },
  {
    name: "get_section", perm: "kb:read",
    description: "Fetch the text of an exact section by sectionRef, e.g. 'MORB Sec. 148', 'MORB App. 78', 'RA 10173 Sec. 20'. Use only when the user gives the section or appendix number. Never guess a number: for topic questions use search_regulations.",
    input_schema: schema({ sectionRef: str("Exact sectionRef such as 'MORB App. 75' or 'RA 10173 Sec. 20'") }, ["sectionRef"]),
    run: async ({ sectionRef }, ctx) => {
      const chunks = await getSection(ctx.db, String(sectionRef), accessScope(ctx.user), 6);
      chunks.forEach((c) => ctx.retrieved.set(c.chunkId, { sectionRef: c.sectionRef }));
      if (!chunks.length) return { error: `Section '${sectionRef}' not found in the corpus. Valid forms: 'MORB Sec. 148', 'MORB App. 75', 'RA 10173 Sec. 20'.` };
      return { sectionRef, chunks: chunks.map((c) => ({ chunkId: c.chunkId, heading: c.heading, text: wrapUntrusted(c.documentTitle, c.content.slice(0, 3000), c.flagged) })) };
    },
  },
  {
    name: "query_findings", perm: "finding:read",
    description: "List security gap findings from the bank's gap analysis, filterable by severity, classification, domain or business service code (e.g. SVC-PAY). Returns codes to cite.",
    input_schema: schema({ severity: str("CRITICAL|HIGH|MEDIUM|LOW"), classification: str("e.g. VISIBILITY_GAP, EVIDENCE_GAP"), domain: str("Security domain"), service: str("Business service code"), openOnly: { type: "boolean" }, limit: int("Max rows (default 10)") }),
    run: async (i, ctx) => {
      const where: any = {};
      if (i.severity) where.severity = String(i.severity).toUpperCase();
      if (i.classification) where.classification = String(i.classification).toUpperCase();
      if (i.domain) where.domain = { contains: String(i.domain), mode: "insensitive" };
      if (i.service) where.businessService = { code: String(i.service) };
      if (i.openOnly !== false) where.status = { in: ["OPEN", "IN_PROGRESS"] };
      const rows = await ctx.db.finding.findMany({ where, take: Math.min(Number(i.limit) || 10, 25), orderBy: [{ severity: "asc" }, { dueDate: "asc" }], include: { businessService: { select: { code: true, name: true } } } });
      const sevOrder: Record<string, number> = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };
      rows.sort((a, b) => sevOrder[a.severity] - sevOrder[b.severity]);
      note(ctx, rows.map((r) => r.code));
      const total = await ctx.db.finding.count({ where });
      return { total, findings: rows.map((r) => ({ code: r.code, title: r.title, severity: r.severity, classification: r.classification, verification: r.verification, service: r.businessService?.name ?? null, status: r.status, regulatoryRefs: r.regulatoryRefs, recommendation: r.recommendation })) };
    },
  },
  {
    name: "query_coverage", perm: "coverage:read",
    description: "Security coverage matrix statistics. Filter by capability key (IDENTITY, ENDPOINT, VULN, MONITORING, WAF, API_SEC, ENCRYPTION, DLP, BACKUP, NETWORK, CONFIG, IR, TESTING, AI_GOV) and/or assetType (AWS_ACCOUNT, APPLICATION, API, ENDPOINT, DATABASE, INFRASTRUCTURE, AI_WORKLOAD). GREEN=verified, AMBER=partial, RED=missing, BLUE=unknown, GRAY=N/A.",
    input_schema: schema({ capability: str("Capability key"), assetType: str("Asset type"), criticalOnly: { type: "boolean", description: "Only assets with criticality ≥ 4" } }),
    run: async (i, ctx) => {
      const where: any = {};
      if (i.capability) where.capability = { key: String(i.capability).toUpperCase() };
      if (i.assetType) where.asset = { assetType: String(i.assetType).toUpperCase() };
      if (i.criticalOnly) where.asset = { ...(where.asset ?? {}), criticality: { gte: 4 } };
      const groups = await ctx.db.coverageCell.groupBy({ by: ["status"], where, _count: { _all: true } });
      const counts = Object.fromEntries(groups.map((g) => [g.status, g._count._all]));
      const gaps = await ctx.db.coverageCell.findMany({ where: { ...where, status: { in: ["RED", "BLUE"] } }, take: 8, include: { asset: { select: { code: true, name: true, criticality: true } }, capability: { select: { key: true } } }, orderBy: { asset: { criticality: "desc" } } });
      const ref = `${i.capability ?? "ALL"}/${i.assetType ?? "ALL"}`;
      note(ctx, [ref, ...gaps.map((g) => g.asset.code)]);
      const applicable = (counts.GREEN ?? 0) + (counts.AMBER ?? 0) + (counts.RED ?? 0) + (counts.BLUE ?? 0);
      return { ref, counts, verifiedCoveragePct: applicable ? Math.round(((counts.GREEN ?? 0) / applicable) * 1000) / 10 : null, unknownCells: counts.BLUE ?? 0, sampleGaps: gaps.map((g) => ({ asset: g.asset.code, name: g.asset.name, criticality: g.asset.criticality, capability: g.capability.key, status: g.status, note: g.note })) };
    },
  },
  {
    name: "query_vulnerabilities", perm: "vuln:read",
    description: "Vulnerability and remediation SLA statistics: overdue counts, SLA compliance by team and severity, top root causes of delay, recurring weaknesses, and top-priority open items.",
    input_schema: schema({ severity: str("CRITICAL|HIGH|MEDIUM|LOW"), team: str("Department code, e.g. DIGITAL"), overdueOnly: { type: "boolean" } }),
    run: async (i, ctx) => {
      const base: any = {};
      if (i.severity) base.severity = String(i.severity).toUpperCase();
      if (i.team) base.department = { code: String(i.team).toUpperCase() };
      const all = await ctx.db.vulnerability.findMany({ where: base, select: { code: true, severity: true, status: true, slaDueAt: true, remediatedAt: true, rootCause: true, recurrenceKey: true, priorityScore: true, kev: true, title: true, department: { select: { code: true } } } });
      const closed = all.filter((v) => v.remediatedAt);
      const met = closed.filter((v) => v.remediatedAt! <= v.slaDueAt).length;
      const overdue = all.filter((v) => OPEN_VULN.includes(v.status) && v.slaDueAt < ctx.now);
      const byTeam: Record<string, { closed: number; met: number; overdue: number }> = {};
      for (const v of all) {
        const t = (byTeam[v.department.code] ??= { closed: 0, met: 0, overdue: 0 });
        if (v.remediatedAt) { t.closed++; if (v.remediatedAt <= v.slaDueAt) t.met++; }
        if (OPEN_VULN.includes(v.status) && v.slaDueAt < ctx.now) t.overdue++;
      }
      const roots: Record<string, number> = {};
      all.filter((v) => v.rootCause).forEach((v) => (roots[v.rootCause!] = (roots[v.rootCause!] ?? 0) + 1));
      const rec: Record<string, number> = {};
      all.forEach((v) => v.recurrenceKey && (rec[v.recurrenceKey] = (rec[v.recurrenceKey] ?? 0) + 1));
      const top = (i.overdueOnly ? overdue : all.filter((v) => OPEN_VULN.includes(v.status))).sort((a, b) => b.priorityScore - a.priorityScore).slice(0, 6);
      note(ctx, ["VULN_SLA_STATS", ...top.map((v) => v.code)]);
      return {
        ref: "VULN_SLA_STATS", total: all.length, open: all.filter((v) => OPEN_VULN.includes(v.status)).length, overdue: overdue.length,
        slaCompliancePct: closed.length ? Math.round((met / closed.length) * 1000) / 10 : null,
        byTeam: Object.fromEntries(Object.entries(byTeam).map(([k, v]) => [k, { slaCompliancePct: v.closed ? Math.round((v.met / v.closed) * 1000) / 10 : null, overdue: v.overdue }])),
        topRootCauses: Object.entries(roots).sort((a, b) => b[1] - a[1]).slice(0, 5),
        recurring: Object.entries(rec).sort((a, b) => b[1] - a[1]).slice(0, 5),
        topPriority: top.map((v) => ({ code: v.code, title: v.title, severity: v.severity, kev: v.kev, priority: v.priorityScore, team: v.department.code })),
      };
    },
  },
  {
    name: "query_tools", perm: "tool:read",
    description: "Security tool inventory with licence utilisation, asset coverage, effectiveness, overlapping capabilities and current recommendation (KEEP/OPTIMIZE/EXPAND/CONSOLIDATE/REPLACE/RETIRE/ACQUIRE/INVESTIGATE).",
    input_schema: schema({ recommendation: str("Filter by recommendation") }),
    run: async (i, ctx) => {
      const rows = await ctx.db.securityProduct.findMany({ where: i.recommendation ? { recommendation: String(i.recommendation).toUpperCase() } : {}, include: { capabilities: { include: { capability: true } } }, orderBy: { annualCostPhp: "desc" } });
      note(ctx, rows.map((r) => r.code));
      const capMap: Record<string, string[]> = {};
      rows.forEach((r) => r.capabilities.filter((c) => c.enabled).forEach((c) => (capMap[c.capability.key] ??= []).push(r.name)));
      return {
        products: rows.map((r) => ({ code: r.code, name: r.name, annualCostPhp: Number(r.annualCostPhp), licenceUsePct: r.purchasedLicenses ? Math.round((r.usedLicenses / r.purchasedLicenses) * 100) : null, assetCoveragePct: r.eligibleAssets ? Math.round((r.protectedAssets / r.eligibleAssets) * 100) : null, effectiveness: r.effectiveness, disabledCapabilities: r.capabilities.filter((c) => !c.enabled).map((c) => c.capability.key), recommendation: r.recommendation, why: r.recommendationWhy })),
        overlaps: Object.entries(capMap).filter(([, v]) => v.length > 1).map(([k, v]) => ({ capability: k, products: v })),
      };
    },
  },
  {
    name: "query_risks", perm: "risk:read",
    description: "Enterprise risk register: open risks ordered by residual score, with inherent/residual scores, appetite, treatment and owner. Includes risks whose score rose or fell since the last quarterly review.",
    input_schema: schema({ minResidual: int("Minimum residual score (1-25)"), category: str("Risk category"), limit: int("Max rows (default 10)") }),
    run: async (i, ctx) => {
      const where: any = { status: { not: "CLOSED" } };
      if (i.minResidual) where.residualScore = { gte: Number(i.minResidual) };
      if (i.category) where.category = { equals: String(i.category), mode: "insensitive" };
      if (!can(ctx.user, "scope:all")) where.departmentId = ctx.user.departmentId;
      const rows = await ctx.db.risk.findMany({ where, orderBy: { residualScore: "desc" }, take: Math.min(Number(i.limit) || 10, 25), include: { owner: { select: { name: true } }, history: { orderBy: { createdAt: "desc" }, take: 1 } } });
      note(ctx, rows.map((r) => r.code));
      return { risks: rows.map((r) => ({ code: r.code, title: r.title, category: r.category, inherent: r.inherentScore, residual: r.residualScore, target: r.targetScore, appetite: r.appetite, treatment: r.treatment, owner: r.owner.name, change: r.history[0] ? r.residualScore - r.history[0].residualScore : 0 })) };
    },
  },
  {
    name: "query_compliance", perm: "compliance:read",
    description: "Regulatory obligations (BSP MORB and RA 10173) with compliance status and evidence status, plus open audit findings with regulatory references. Use for examination readiness questions.",
    input_schema: schema({ status: str("COMPLIANT|PARTIAL|NON_COMPLIANT|NOT_ASSESSED") }),
    run: async (i, ctx) => {
      const obl = await ctx.db.regulatoryObligation.findMany({ where: i.status ? { status: String(i.status) } : {}, orderBy: { code: "asc" } });
      const audits = await ctx.db.auditFinding.findMany({ where: { status: { not: "CLOSED" }, regulatoryRef: { not: null } }, take: 8, orderBy: { dueDate: "asc" } });
      note(ctx, [...obl.map((o) => o.code), ...audits.map((a) => a.code)]);
      return { obligations: obl.map((o) => ({ code: o.code, title: o.title, citation: o.citation, status: o.status, evidence: o.evidenceStatus })), openAuditFindingsWithRegRef: audits.map((a) => ({ code: a.code, title: a.title, auditorType: a.auditorType, status: a.status, ref: a.regulatoryRef, overdue: a.dueDate < ctx.now })) };
    },
  },
  {
    name: "query_vendors", perm: "vendor:read",
    description: "Third-party / outsourcing vendors with tier, data access, assessment status, outsourcing notification flag and contract right-to-audit.",
    input_schema: schema({ assessmentStatus: str("CURRENT|DUE|OVERDUE|NOT_STARTED"), tier: int("1, 2 or 3") }),
    run: async (i, ctx) => {
      const where: any = {};
      if (i.assessmentStatus) where.assessmentStatus = String(i.assessmentStatus).toUpperCase();
      if (i.tier) where.tier = Number(i.tier);
      const rows = await ctx.db.vendor.findMany({ where, include: { contracts: true }, orderBy: [{ tier: "asc" }, { nextAssessmentDue: "asc" }], take: 30 });
      note(ctx, rows.map((r) => r.code));
      return { total: rows.length, vendors: rows.map((r) => ({ code: r.code, name: r.name, tier: r.tier, dataAccess: r.dataAccess, assessment: r.assessmentStatus, nextDue: r.nextAssessmentDue.toISOString().slice(0, 10), outsourcingNotified: r.outsourcingNotified, rightToAudit: r.contracts.every((c) => c.rightToAudit) })) };
    },
  },
  {
    name: "query_privacy", perm: "privacy:read",
    description: "Personal-data processing activities with lawful basis, sensitive personal information flag, privacy impact assessment status and retention.",
    input_schema: schema({}),
    run: async (_i, ctx) => {
      const rows = await ctx.db.dataProcessingActivity.findMany({ orderBy: { code: "asc" } });
      note(ctx, rows.map((r) => r.code));
      return { activities: rows.map((r) => ({ code: r.code, name: r.name, sensitivePI: r.sensitivePI, lawfulBasis: r.lawfulBasis, pia: r.piaStatus, retention: r.retention, sharing: r.thirdPartySharing })) };
    },
  },
  {
    name: "query_ai_use_cases", perm: "engineering:read",
    description: "AI use-case inventory with risk tier, governance assessment status, guardrails and human oversight flags.",
    input_schema: schema({ governanceStatus: str("ASSESSED|IN_REVIEW|UNASSESSED") }),
    run: async (i, ctx) => {
      const rows = await ctx.db.aiUseCase.findMany({ where: i.governanceStatus ? { governanceStatus: String(i.governanceStatus).toUpperCase() } : {}, orderBy: { code: "asc" } });
      note(ctx, rows.map((r) => r.code));
      return { useCases: rows.map((r) => ({ code: r.code, name: r.name, riskTier: r.riskTier, governance: r.governanceStatus, guardrails: r.guardrails, humanOversight: r.humanOversight, data: r.dataClassification })) };
    },
  },
  {
    name: "query_incidents", perm: "incident:read",
    description: "Security incidents in the last 12 months with severity, status, detection-to-containment time and BSP reportability flag.",
    input_schema: schema({ severity: str("SEV1..SEV4") }),
    run: async (i, ctx) => {
      const rows = await ctx.db.incident.findMany({ where: i.severity ? { severity: String(i.severity) } : {}, orderBy: { detectedAt: "desc" }, take: 20 });
      note(ctx, rows.map((r) => r.code));
      return { incidents: rows.map((r) => ({ code: r.code, title: r.title, severity: r.severity, status: r.status, hoursToContain: r.containedAt ? Math.round((r.containedAt.getTime() - r.detectedAt.getTime()) / 3600000) : null, reportableToBsp: r.reportableToBsp })) };
    },
  },
  {
    name: "query_bcp", perm: "compliance:read",
    description: "Business continuity plans per business service: RTO/RPO, last recovery test date and result.",
    input_schema: schema({}),
    run: async (_i, ctx) => {
      const rows = await ctx.db.bcpPlan.findMany({ include: { businessService: { select: { name: true } } } });
      note(ctx, rows.map((r) => r.code));
      return { plans: rows.map((r) => ({ code: r.code, service: r.businessService.name, rtoHours: r.rtoHours, lastTested: r.lastTestedAt?.toISOString().slice(0, 10) ?? null, result: r.testResult })) };
    },
  },
  {
    name: "query_budget", perm: "budget:read",
    description: "Security budget (PHP) planned vs actual by category and fiscal year, and proposed investments with any human-supplied financial inputs.",
    input_schema: schema({ fiscalYear: int("e.g. 2026") }),
    run: async (i, ctx) => {
      const fy = Number(i.fiscalYear) || ctx.now.getUTCFullYear();
      const lines = await ctx.db.budgetLine.findMany({ where: { fiscalYear: fy } });
      const inv = await ctx.db.investment.findMany();
      note(ctx, inv.map((x) => x.code));
      return { fiscalYear: fy, lines: lines.map((l) => ({ category: l.category, plannedPhp: Number(l.plannedPhp), actualPhp: Number(l.actualPhp) })), investments: inv.map((x) => ({ code: x.code, title: x.title, status: x.status, option: x.option, amountPhp: Number(x.amountPhp), financialInputsProvided: x.slePhp !== null && x.aroBefore !== null && x.aroAfter !== null })) };
    },
  },
  {
    name: "query_threats", perm: "threat:read",
    description: "Recent threat intelligence and MITRE ATT&CK detection coverage.",
    input_schema: schema({}),
    run: async (_i, ctx) => {
      const [ti, det] = await Promise.all([ctx.db.threatIntel.findMany({ orderBy: { publishedAt: "desc" }, take: 8 }), ctx.db.detectionCoverage.findMany()]);
      note(ctx, det.map((d) => d.technique));
      return { threats: ti.map((t) => ({ title: t.title, severity: t.severity, techniques: t.techniques })), detection: det.map((d) => ({ technique: d.technique, name: d.name, status: d.status })) };
    },
  },
  {
    name: "query_audit", perm: "audit:read",
    description: "Open internal, external and BSP examination audit findings.",
    input_schema: schema({ auditorType: str("INTERNAL|EXTERNAL|BSP_EXAMINATION") }),
    run: async (i, ctx) => {
      const rows = await ctx.db.auditFinding.findMany({ where: { status: { not: "CLOSED" }, ...(i.auditorType ? { auditorType: String(i.auditorType) } : {}) }, take: 20, orderBy: { dueDate: "asc" } });
      note(ctx, rows.map((r) => r.code));
      return { findings: rows.map((r) => ({ code: r.code, title: r.title, auditorType: r.auditorType, severity: r.severity, status: r.status, repeat: r.repeatFinding, overdue: r.dueDate < ctx.now })) };
    },
  },
  {
    name: "query_metrics", perm: "dashboard:read",
    description: "Monthly historical security metrics (12 months), e.g. phishing_click_rate, training_completion, overdue_vulns, control_coverage.",
    input_schema: schema({ metric: str("Metric key") }, ["metric"]),
    run: async (i, ctx) => {
      const rows = await ctx.db.metricSnapshot.findMany({ where: { metric: String(i.metric), departmentId: null }, orderBy: { period: "asc" } });
      note(ctx, [`METRIC:${i.metric}`]);
      return { metric: i.metric, ref: `METRIC:${i.metric}`, series: rows.map((r) => ({ period: r.period.toISOString().slice(0, 7), value: r.value })) };
    },
  },
  {
    name: "score_risk",
    description: "Deterministic 5x5 risk scoring. Returns inherent and residual scores and ratings. Never compute risk scores yourself.",
    input_schema: schema({ likelihood: int("1-5"), impact: int("1-5"), controlEffectiveness: str("EFFECTIVE|PARTIALLY_EFFECTIVE|INEFFECTIVE", { enum: ["EFFECTIVE", "PARTIALLY_EFFECTIVE", "INEFFECTIVE"] }) }, ["likelihood", "impact", "controlEffectiveness"]),
    run: async (i, ctx) => { note(ctx, ["SCORE_RISK"]); return { ref: "SCORE_RISK", ...scoreRisk({ likelihood: Number(i.likelihood), impact: Number(i.impact), controlEffectiveness: i.controlEffectiveness }) }; },
  },
  {
    name: "calc_ale_rosi",
    description: "Deterministic ALE and ROSI with optional low/base/high cases. Call it whenever the user gives an SLE, an ARO before, an ARO after and an annual cost: pass single values as the Base fields (low and high default to base). Never invent inputs: if any of those four are missing, do not call this tool; list the missing inputs instead.",
    input_schema: schema({
      sleLow: { type: "number" }, sleBase: { type: "number" }, sleHigh: { type: "number" },
      aroBeforeLow: { type: "number" }, aroBeforeBase: { type: "number" }, aroBeforeHigh: { type: "number" },
      aroAfterLow: { type: "number" }, aroAfterBase: { type: "number" }, aroAfterHigh: { type: "number" },
      annualCostPhp: { type: "number" },
    }, ["sleBase", "aroBeforeBase", "aroAfterBase", "annualCostPhp"]),
    run: async (i, ctx) => {
      note(ctx, ["CALC_ALE_ROSI"]);
      const t = (lo: any, b: any, hi: any) => ({ low: Number(lo ?? b), base: Number(b), high: Number(hi ?? b) });
      return { ref: "CALC_ALE_ROSI", ...calcAleRosi({ slePhp: t(i.sleLow, i.sleBase, i.sleHigh), aroBefore: t(i.aroBeforeLow, i.aroBeforeBase, i.aroBeforeHigh), aroAfter: t(i.aroAfterLow, i.aroAfterBase, i.aroAfterHigh), annualCostPhp: Number(i.annualCostPhp) }) };
    },
  },
];

const GENERIC = new Set(tokenize("what which does do say says require requirement requirements bsp morb bank banks our we us must should under according data privacy act ra 10173 section appendix app sec regulation regulations rule rules guideline guidelines"));
/** Answerability check: share of the query's key terms present in the top chunks, plus a corpus-date check. */
export function evidenceStrength(query: string, text: string) {
  const terms = [...new Set(tokenize(query))].filter((t) => !GENERIC.has(t) && t.length > 2);
  const have = new Set(tokenize(text));
  const overlap = terms.length ? terms.filter((t) => have.has(t)).length / terms.length : 1;
  const afterCorpusDate = (query.match(/\b20(2[4-9]|3\d)\b/g) ?? []).length > 0;
  return { overlap, afterCorpusDate, weak: overlap < 0.5 || (afterCorpusDate && overlap < 0.85) };
}

export const DELEGATE_TOOL: Anthropic.Tool = {
  name: "delegate",
  description: "Assign a focused review to a specialist agent and receive its cited findings. Required for BSP compliance, examination readiness, privacy and vendor questions. Specialists: GRC (BSP MORB governance and IT risk), DATA_PRIVACY (RA 10173), THIRD_PARTY (vendors and outsourcing), plus SOC, CLOUD, VULN_MGMT, AI_SECURITY, INVESTMENT, RESILIENCE, IDENTITY, APPSEC, INFRA, THREAT_INTEL.",
  input_schema: schema({ agentKey: str("Specialist agent key"), task: str("Specific review instruction") }, ["agentKey", "task"]),
};

export function toolDefsFor(names: string[]): Anthropic.Tool[] {
  return TOOLS.filter((t) => names.includes(t.name)).map((t) => ({ name: t.name, description: t.description, input_schema: t.input_schema }));
}

export async function runTool(name: string, input: unknown, ctx: ToolContext): Promise<{ ok: boolean; result: unknown }> {
  const t = TOOLS.find((x) => x.name === name);
  if (!t) return { ok: false, result: { error: `Unknown tool ${name}` } };
  if (ctx.failTools?.has(name)) return { ok: false, result: { error: `${name} is temporarily unavailable (upstream timeout)` } };
  if (t.perm && !can(ctx.user, t.perm)) return { ok: false, result: { error: `Not authorised: your role lacks ${t.perm}. Data was not retrieved.` } };
  try { return { ok: true, result: await t.run(input ?? {}, ctx) }; }
  catch (e) { return { ok: false, result: { error: (e as Error).message } }; }
}
