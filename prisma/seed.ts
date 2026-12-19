/* eslint-disable @typescript-eslint/no-explicit-any */
// Synthetic demonstration data for "Bangko Demo Digital Bank" (fictional).
// Every record is invented. Dashboard numbers are computed from these rows.
import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { ROLE_DEFS } from "../src/lib/rbac";
import { AGENTS, DEFAULT_PERMISSIONS } from "../src/lib/agents";
import { scoreRisk, addDays, vulnPriority } from "../src/lib/riskmath";
import { buildSystemPrompt } from "../src/server/ai/prompts";

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

// Deterministic PRNG so the demo is reproducible.
let seed = 20261219;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const pick = <T,>(a: readonly T[]): T => a[Math.floor(rnd() * a.length)];
const int = (lo: number, hi: number) => lo + Math.floor(rnd() * (hi - lo + 1));
const chance = (p: number) => rnd() < p;
const pad = (n: number, w = 3) => String(n).padStart(w, "0");
export const NOW = new Date("2026-12-19T08:00:00Z");
const daysAgo = (d: number) => new Date(NOW.getTime() - d * 86400000);
const daysAhead = (d: number) => new Date(NOW.getTime() + d * 86400000);

async function main() {
  // Seeding erases the target database, and the default password is public: never use it on a hosted one.
  const host = new URL(process.env.DATABASE_URL!).hostname;
  if (!["localhost", "127.0.0.1", "db"].includes(host) && (process.env.DEMO_PASSWORD ?? "").length < 12) throw new Error("Set DEMO_PASSWORD (12+ characters) before seeding a hosted database. Nothing was changed.");
  console.log("Resetting demo data…");
  // Order matters for FK constraints.
  const tables = [
    "AgentFinding", "AgentExecution", "AiMessage", "AiConversation", "AiAgent", "DocumentChunk", "Evidence", "Document",
    "ApprovalStep", "RiskAcceptance", "RiskHistory", "RemediationTask", "FindingEvidence", "FindingAsset", "Finding",
    "CoverageCell", "ProductCapability", "ControlImplementation", "ControlAssessment", "ControlMapping", "RegulatoryObligation",
    "FrameworkRequirement", "Framework", "SecurityControl", "SecurityProduct", "SecurityCapability", "Vulnerability",
    "AssetDependency", "Asset", "Incident", "BcpPlan", "Risk", "BusinessService", "Contract", "Vendor", "AuditFinding",
    "Policy", "DataProcessingActivity", "AiUseCase", "MaturityAssessment", "BudgetLine", "RoadmapItem", "Investment",
    "MetricSnapshot", "Notification", "AuditLog", "Report", "User", "Role", "Department", "Organization", "Integration",
    "SlaPolicy", "WorkflowConfig", "SystemSetting", "ThreatIntel", "DetectionCoverage", "SecurityTest",
  ];
  const keepCorpus = process.env.SEED_KEEP_CORPUS === "1";
  for (const t of tables) {
    if (keepCorpus && ["DocumentChunk", "Document"].includes(t)) continue;
    await prisma.$executeRawUnsafe(`DELETE FROM "${t}"`);
  }

  const org = await prisma.organization.create({ data: { name: "Bangko Demo Digital Bank (SYNTHETIC)" } });

  const DEPTS = [
    ["CISO", "Office of the CISO"], ["SOC", "Security Operations"], ["SECENG", "Infrastructure Security"], ["APPSEC", "Application Security"],
    ["CLOUD", "Cloud Platform"], ["IAM", "Identity and Access"], ["GRC", "Governance, Risk and Compliance"], ["PRIVACY", "Data Protection Office"],
    ["ARCH", "Security Architecture"], ["VULN", "Vulnerability Management"], ["ASSURANCE", "Security Assurance"], ["AUDIT", "Internal Audit"],
    ["DIGITAL", "Digital Banking"], ["PAYMENTS", "Payments"], ["CORE", "Core Banking IT"], ["EUC", "End User Computing"], ["ITINFRA", "IT Infrastructure"],
  ] as const;
  const dept: Record<string, string> = {};
  for (const [code, name] of DEPTS) dept[code] = (await prisma.department.create({ data: { code, name, organizationId: org.id } })).id;

  const role: Record<string, string> = {};
  for (const r of ROLE_DEFS)
    role[r.key] = (await prisma.role.create({ data: { key: r.key, name: r.name, description: r.description, permissions: r.permissions, readOnly: !!r.readOnly } })).id;

  const pw = await bcrypt.hash(process.env.DEMO_PASSWORD || "Demo!2026", 10);
  const USERS: [string, string, string, string][] = [
    ["ciso@demo.bank", "Maria Santos (CISO)", "CISO", "CISO"],
    ["deputy@demo.bank", "Jose Reyes (Deputy CISO)", "DEPUTY_CISO", "CISO"],
    ["director@demo.bank", "Ana Cruz (Security Director)", "SECURITY_DIRECTOR", "SECENG"],
    ["socmgr@demo.bank", "Paolo Garcia (SOC Manager)", "SOC_MANAGER", "SOC"],
    ["analyst@demo.bank", "Lea Mendoza (SOC Analyst)", "SOC_ANALYST", "SOC"],
    ["infrasec@demo.bank", "Carlo Bautista (Infra Sec Engineer)", "INFRA_SEC_ENGINEER", "SECENG"],
    ["appsec@demo.bank", "Rina Flores (AppSec Engineer)", "APPSEC_ENGINEER", "APPSEC"],
    ["architect@demo.bank", "Miguel Torres (Security Architect)", "SECURITY_ARCHITECT", "ARCH"],
    ["grc@demo.bank", "Grace Villanueva (GRC Officer)", "GRC_OFFICER", "GRC"],
    ["dpo@demo.bank", "Ramon Aquino (DPO)", "DPO", "PRIVACY"],
    ["vulnmgr@demo.bank", "Tess Ramos (Vulnerability Manager)", "VULN_MANAGER", "VULN"],
    ["assurance@demo.bank", "Ken Navarro (Assurance Specialist)", "ASSURANCE_SPECIALIST", "ASSURANCE"],
    ["auditor@demo.bank", "Liza Castro (Internal Auditor)", "INTERNAL_AUDITOR", "AUDIT"],
    ["bizowner@demo.bank", "Dan Lim (Business Risk Owner, Digital)", "BUSINESS_RISK_OWNER", "DIGITAL"],
    ["payowner@demo.bank", "Joy Tan (Business Risk Owner, Payments)", "BUSINESS_RISK_OWNER", "PAYMENTS"],
    ["board@demo.bank", "Board Member (Executive Viewer)", "EXECUTIVE_VIEWER", "CISO"],
    ["admin@demo.bank", "Sys Admin", "SYSTEM_ADMIN", "ITINFRA"],
  ];
  const user: Record<string, string> = {};
  for (const [email, name, r, d] of USERS)
    user[r + ":" + email] = (await prisma.user.create({ data: { email, name, passwordHash: pw, roleId: role[r], departmentId: dept[d] } })).id;
  const U = (email: string) => Object.entries(user).find(([k]) => k.endsWith(":" + email))![1];

  // ── Business services ──
  const SERVICES = [
    ["SVC-MOB", "Mobile Banking App", 5, "DIGITAL", "Dan Lim"], ["SVC-WEB", "Internet Banking Portal", 5, "DIGITAL", "Dan Lim"],
    ["SVC-PAY", "InstaPay / PESONet Payments", 5, "PAYMENTS", "Joy Tan"], ["SVC-CARD", "Card Issuing and Processing", 5, "PAYMENTS", "Joy Tan"],
    ["SVC-LOAN", "Digital Lending", 4, "DIGITAL", "Dan Lim"], ["SVC-ONB", "Customer Onboarding and eKYC", 4, "DIGITAL", "Dan Lim"],
    ["SVC-CORE", "Core Banking Ledger", 5, "CORE", "Core Banking Head"], ["SVC-API", "Open Finance API Gateway", 4, "DIGITAL", "Dan Lim"],
    ["SVC-TREAS", "Treasury Operations", 3, "CORE", "Treasury Head"], ["SVC-CRM", "Contact Centre and CRM", 3, "DIGITAL", "Service Head"],
    ["SVC-HR", "HR and Payroll", 2, "ITINFRA", "HR Head"], ["SVC-AI", "AI Customer Assistant", 3, "DIGITAL", "Dan Lim"],
  ] as const;
  const svc: Record<string, string> = {};
  for (const [code, name, crit, d, owner] of SERVICES)
    svc[code] = (await prisma.businessService.create({ data: { code, name, criticality: crit, departmentId: dept[d], ownerName: owner, description: `${name} (synthetic business service)` } })).id;
  const svcCodes = Object.keys(svc);

  // ── Assets ──
  type A = { code: string; name: string; assetType: string; environment: string; criticality: number; internetFacing: boolean; inInventory: boolean; businessServiceId: string | null; departmentId: string; ownerName: string; attributes: any };
  const assets: A[] = [];
  for (let i = 1; i <= 100; i++) {
    const env = i <= 40 ? "PROD" : i <= 70 ? "UAT" : "DEV";
    const s = pick(svcCodes);
    assets.push({ code: `AWS-${pad(i)}`, name: `aws-${env.toLowerCase()}-${s.slice(4).toLowerCase()}-${pad(i)}`, assetType: "AWS_ACCOUNT", environment: env, criticality: env === "PROD" ? int(4, 5) : int(1, 3), internetFacing: chance(0.4), inInventory: true, businessServiceId: svc[s], departmentId: dept.CLOUD, ownerName: "Cloud Platform Lead", attributes: { accountId: `9${pad(i, 11)}`, region: pick(["ap-southeast-1", "ap-southeast-1", "ap-northeast-1"]) } });
  }
  const APPS = ["Mobile App Backend", "Web Portal", "Payments Switch", "Card Management", "Loan Origination", "eKYC Service", "Core Ledger", "API Gateway", "Treasury System", "CRM", "HRIS", "AI Assistant"];
  for (let i = 1; i <= 50; i++) {
    const s = svcCodes[(i - 1) % svcCodes.length];
    assets.push({ code: `APP-${pad(i)}`, name: `${APPS[(i - 1) % APPS.length]} ${i > 12 ? "module " + i : ""}`.trim(), assetType: "APPLICATION", environment: "PROD", criticality: int(3, 5), internetFacing: chance(0.5), inInventory: true, businessServiceId: svc[s], departmentId: pick([dept.DIGITAL, dept.PAYMENTS, dept.CORE]), ownerName: pick(["Digital Dev Lead", "Payments Dev Lead", "Core IT Lead"]), attributes: { language: pick(["Java", "Node.js", "Kotlin", ".NET", "Python"]) } });
  }
  for (let i = 1; i <= 200; i++) {
    const s = pick(["SVC-MOB", "SVC-WEB", "SVC-PAY", "SVC-API", "SVC-LOAN", "SVC-ONB", "SVC-CARD"]);
    // Scenario: incomplete API inventory — 38 APIs discovered by API security tooling but absent from the official inventory.
    assets.push({ code: `API-${pad(i)}`, name: `/${pick(["v1", "v2", "v3"])}/${pick(["accounts", "transfers", "cards", "loans", "kyc", "payees", "statements", "otp", "rewards", "fx"])}/${pick(["list", "create", "verify", "status", "history", "limits"])}`, assetType: "API", environment: "PROD", criticality: int(2, 5), internetFacing: chance(0.7), inInventory: i > 38, businessServiceId: svc[s], departmentId: dept.DIGITAL, ownerName: "API Platform Lead", attributes: { auth: pick(["OAuth2", "OAuth2", "mTLS", "API key", "none"]) } });
  }
  for (let i = 1; i <= 2000; i++) {
    assets.push({ code: `EP-${pad(i, 4)}`, name: `${pick(["LAP", "LAP", "DSK", "VDI"])}-${pad(i, 4)}`, assetType: "ENDPOINT", environment: "PROD", criticality: chance(0.1) ? 4 : 2, internetFacing: false, inInventory: true, businessServiceId: null, departmentId: dept.EUC, ownerName: "EUC Lead", attributes: { os: pick(["Windows 11", "Windows 11", "Windows 10", "macOS 15"]) } });
  }
  for (let i = 1; i <= 25; i++) assets.push({ code: `DB-${pad(i)}`, name: `${pick(["pg", "oracle", "mssql", "aurora"])}-${pick(svcCodes).slice(4).toLowerCase()}-${pad(i)}`, assetType: "DATABASE", environment: "PROD", criticality: int(4, 5), internetFacing: false, inInventory: true, businessServiceId: svc[pick(svcCodes)], departmentId: dept.CORE, ownerName: "DBA Lead", attributes: { containsPII: chance(0.7) } });
  for (let i = 1; i <= 40; i++) assets.push({ code: `INF-${pad(i)}`, name: `${pick(["fw", "lb", "dns", "proxy", "esxi", "ad-dc", "jump"])}-${pad(i)}`, assetType: "INFRASTRUCTURE", environment: "PROD", criticality: int(3, 5), internetFacing: chance(0.2), inInventory: true, businessServiceId: svc[pick(svcCodes)], departmentId: dept.ITINFRA, ownerName: "Infra Lead", attributes: {} });
  for (let i = 1; i <= 20; i++) assets.push({ code: `AIW-${pad(i)}`, name: `ai-workload-${pad(i)}`, assetType: "AI_WORKLOAD", environment: i <= 12 ? "PROD" : "UAT", criticality: int(2, 4), internetFacing: chance(0.3), inInventory: true, businessServiceId: svc["SVC-AI"], departmentId: dept.DIGITAL, ownerName: "AI Platform Lead", attributes: { model: pick(["Bedrock Claude", "Bedrock Titan", "In-house ML"]) } });
  await prisma.asset.createMany({ data: assets });
  const assetRows = await prisma.asset.findMany({ select: { id: true, code: true, assetType: true, criticality: true, internetFacing: true, businessServiceId: true, environment: true, inInventory: true } });
  const byType = (t: string) => assetRows.filter((a) => a.assetType === t);
  // Dependencies: APIs depend on apps; apps on databases.
  const apps = byType("APPLICATION"), dbs = byType("DATABASE"), apis = byType("API");
  const deps: { fromId: string; toId: string }[] = [];
  apis.forEach((a, i) => deps.push({ fromId: a.id, toId: apps[i % apps.length].id }));
  apps.forEach((a, i) => deps.push({ fromId: a.id, toId: dbs[i % dbs.length].id }));
  await prisma.assetDependency.createMany({ data: deps, skipDuplicates: true });

  // ── Vendors and contracts ──
  const VENDORS = ["CrowdStrike", "Splunk", "Netskope", "Proofpoint", "Microsoft", "ManageEngine (Zoho)", "Amazon Web Services", "Snyk", "Traceable AI", "Tenable", "Wiz", "Core Banking Vendor A", "Card Processor B", "eKYC Provider C", "Cloud Contact Centre D", "Managed SOC Partner E", "Pentest Firm F", "Payroll SaaS G", "SMS Gateway H", "Print and Mail I", "Data Centre J", "Backup SaaS K", "Credit Bureau L", "Fraud Analytics M", "HR SaaS N", "Collections Agency O", "Document Mgmt P", "Network MSP Q", "ATM Services R", "AI Gateway Vendor S"];
  const vendorId: Record<string, string> = {};
  for (let i = 0; i < VENDORS.length; i++) {
    const tier = i < 12 ? 1 : i < 22 ? 2 : 3;
    // Scenario: delayed vendor assessments — 9 vendors overdue.
    const overdue = [11, 12, 13, 14, 15, 17, 21, 23, 27].includes(i);
    const status = overdue ? "OVERDUE" : i % 7 === 0 ? "DUE" : i === 29 ? "NOT_STARTED" : "CURRENT";
    const v = await prisma.vendor.create({ data: {
      code: `VEN-${pad(i + 1)}`, name: VENDORS[i], category: i < 11 || i === 29 ? "Security technology" : pick(["Outsourced IT service", "SaaS", "Processing", "Professional services"]),
      tier, dataAccess: i >= 11 && i <= 24 ? pick(["CUSTOMER_PII", "FINANCIAL", "CUSTOMER_PII"]) : pick(["NONE", "INTERNAL"]),
      assessmentStatus: status, lastAssessedAt: status === "NOT_STARTED" ? null : daysAgo(overdue ? int(400, 600) : int(30, 300)),
      nextAssessmentDue: overdue ? daysAgo(int(20, 200)) : daysAhead(int(10, 300)), outsourcingNotified: !(i === 14 || i === 15),
    } });
    vendorId[VENDORS[i]] = v.id;
    await prisma.contract.create({ data: { vendorId: v.id, reference: `CTR-${pad(i + 1)}`, startDate: daysAgo(int(200, 900)), endDate: daysAhead(int(-30, 700)), valuePhp: int(2, 90) * 1_000_000, rightToAudit: !(i === 13 || i === 16) } });
  }

  // ── Capabilities and products ──
  const CAPS = [
    ["IDENTITY", "Identity protection"], ["ENDPOINT", "Endpoint protection"], ["VULN", "Vulnerability management"], ["MONITORING", "Security monitoring"],
    ["WAF", "WAF"], ["API_SEC", "API security"], ["ENCRYPTION", "Encryption"], ["DLP", "DLP"], ["BACKUP", "Backup"], ["NETWORK", "Network security"],
    ["CONFIG", "Configuration management"], ["IR", "Incident response"], ["TESTING", "Security testing"], ["AI_GOV", "AI governance"],
  ] as const;
  const cap: Record<string, string> = {};
  for (let i = 0; i < CAPS.length; i++) cap[CAPS[i][0]] = (await prisma.securityCapability.create({ data: { key: CAPS[i][0], name: CAPS[i][1], ordinal: i } })).id;

  // [code, name, vendor, category, cost(M PHP), purchased, used, eligible, protected, integration, effectiveness, caps supported, caps enabled, recommendation, why]
  const PRODUCTS: any[] = [
    ["SP-01", "CrowdStrike Falcon", "CrowdStrike", "EDR", 18.5, 2200, 1810, 2000, 1810, "INTEGRATED", 86, ["ENDPOINT", "IR", "VULN"], ["ENDPOINT", "IR"], "EXPAND", "Effective EDR (86); 190 eligible endpoints unprotected and the Spotlight vulnerability module is licensed but not enabled."],
    ["SP-02", "Splunk Enterprise Security", "Splunk", "SIEM", 32.0, 500, 410, 100, 61, "PARTIAL", 72, ["MONITORING", "IR"], ["MONITORING", "IR"], "OPTIMIZE", "Only 61 of 100 AWS accounts forward CloudTrail to Splunk; fix log onboarding before adding new monitoring tools."],
    ["SP-03", "Netskope SSE", "Netskope", "SSE / CASB", 14.0, 2200, 880, 2000, 880, "PARTIAL", 58, ["NETWORK", "DLP"], ["NETWORK"], "OPTIMIZE", "40% licence use; inline DLP capability purchased but not enabled while Proofpoint DLP covers email only."],
    ["SP-04", "Proofpoint DLP", "Proofpoint", "DLP", 9.5, 2200, 2050, 2000, 1900, "INTEGRATED", 64, ["DLP"], ["DLP"], "CONSOLIDATE", "Overlaps with Netskope DLP; evaluate consolidating on one DLP platform at renewal."],
    ["SP-05", "Microsoft Intune", "Microsoft", "UEM", 6.0, 2200, 1650, 2000, 1650, "INTEGRATED", 75, ["CONFIG", "ENDPOINT"], ["CONFIG"], "KEEP", "Primary endpoint configuration baseline."],
    ["SP-06", "ManageEngine Endpoint Central", "ManageEngine (Zoho)", "UEM / Patch", 4.2, 2000, 620, 2000, 620, "NOT_INTEGRATED", 41, ["CONFIG", "VULN"], ["CONFIG", "VULN"], "RETIRE", "Overlaps Intune for configuration; 31% use. Retire after moving patch reporting to Intune and Falcon Spotlight."],
    ["SP-07", "AWS WAF", "Amazon Web Services", "WAF", 3.1, 0, 0, 40, 26, "INTEGRATED", 70, ["WAF"], ["WAF"], "EXPAND", "14 internet-facing production accounts have no WAF association."],
    ["SP-08", "Amazon GuardDuty", "Amazon Web Services", "Cloud threat detection", 2.4, 0, 0, 100, 63, "PARTIAL", 78, ["MONITORING"], ["MONITORING"], "EXPAND", "Not enabled in 37 accounts, including 9 production accounts."],
    ["SP-09", "AWS Security Hub", "Amazon Web Services", "CSPM", 1.8, 0, 0, 100, 70, "PARTIAL", 66, ["CONFIG", "VULN"], ["CONFIG"], "CONSOLIDATE", "Overlaps the third-party CSPM; decide on a single posture source of truth."],
    ["SP-10", "AWS CloudTrail", "Amazon Web Services", "Audit logging", 1.2, 0, 0, 100, 92, "INTEGRATED", 88, ["MONITORING"], ["MONITORING"], "KEEP", "Organisation trail covers 92 accounts; 8 legacy accounts outside the organisation."],
    ["SP-11", "Amazon CloudWatch", "Amazon Web Services", "Observability", 2.0, 0, 0, 100, 85, "INTEGRATED", 60, ["MONITORING"], ["MONITORING"], "KEEP", "Operational telemetry; limited security use cases."],
    ["SP-12", "Snyk", "Snyk", "SAST / SCA", 7.8, 300, 140, 50, 29, "PARTIAL", 62, ["TESTING", "VULN"], ["TESTING", "VULN"], "OPTIMIZE", "Only 29 of 50 applications are onboarded; 160 developer seats unused."],
    ["SP-13", "Traceable AI", "Traceable AI", "API security", 8.5, 0, 0, 200, 112, "PARTIAL", 69, ["API_SEC"], ["API_SEC"], "EXPAND", "Discovered 38 shadow APIs absent from inventory; 88 APIs not yet instrumented."],
    ["SP-14", "Microsoft Entra ID P2", "Microsoft", "Identity", 11.0, 2400, 2280, 2000, 1960, "INTEGRATED", 82, ["IDENTITY"], ["IDENTITY"], "KEEP", "MFA and conditional access in place; PIM not enabled for 12 cloud admin roles."],
    ["SP-15", "Amazon Bedrock", "Amazon Web Services", "AI platform", 5.5, 0, 0, 20, 12, "PARTIAL", 55, ["AI_GOV"], [], "INVESTIGATE", "Guardrails not configured for 8 of 12 production AI workloads; ownership of AI governance unclear."],
    ["SP-16", "AI Gateway", "AI Gateway Vendor S", "AI gateway", 3.0, 0, 0, 20, 6, "NOT_INTEGRATED", 35, ["AI_GOV"], ["AI_GOV"], "INVESTIGATE", "Purchased 6 months ago; only 6 AI workloads routed through it."],
    ["SP-17", "Wiz CSPM", "Wiz", "CSPM", 12.0, 0, 0, 100, 88, "INTEGRATED", 80, ["CONFIG", "VULN"], ["CONFIG", "VULN"], "KEEP", "Primary cloud posture tool; consider retiring duplicate Security Hub standards."],
    ["SP-18", "Tenable Vulnerability Management", "Tenable", "Vulnerability scanner", 6.5, 2600, 2300, 2400, 2150, "INTEGRATED", 77, ["VULN"], ["VULN"], "KEEP", "Primary infrastructure scanner."],
    ["SP-19", "Managed SOC (MDR)", "Managed SOC Partner E", "MDR service", 15.0, 0, 0, 1, 1, "INTEGRATED", 70, ["MONITORING", "IR"], ["MONITORING", "IR"], "OPTIMIZE", "Contract SLA met; scope excludes AWS accounts not onboarded to Splunk."],
    ["SP-20", "Backup SaaS", "Backup SaaS K", "Backup", 4.0, 0, 0, 25, 21, "INTEGRATED", 65, ["BACKUP"], ["BACKUP"], "OPTIMIZE", "4 production databases lack tested restores in the last 12 months."],
  ];
  const prod: Record<string, string> = {};
  for (const p of PRODUCTS) {
    const [code, name, vendor, category, cost, purchased, used, eligible, protectedN, integ, eff, supported, enabled, rec, why] = p;
    const row = await prisma.securityProduct.create({ data: {
      code, name, vendorName: vendor, vendorId: vendorId[vendor] ?? null, category, businessOwner: "CISO Office", technicalOwner: pick(["SOC Manager", "Infra Sec Lead", "Cloud Sec Lead", "AppSec Lead"]),
      annualCostPhp: cost * 1_000_000, contractStart: daysAgo(int(200, 700)), renewalDate: daysAhead(int(20, 330)), purchasedLicenses: purchased, usedLicenses: used,
      eligibleAssets: eligible, protectedAssets: protectedN, integrationStatus: integ, effectiveness: eff, dependencies: [], recommendation: rec, recommendationWhy: why,
    } });
    prod[code] = row.id;
    for (const c of supported) await prisma.productCapability.create({ data: { productId: row.id, capabilityId: cap[c], supported: true, enabled: enabled.includes(c) } });
  }

  // ── Evidence documents (metadata) ──
  const evid: string[] = [];
  for (let i = 1; i <= 60; i++) {
    const e = await prisma.evidence.create({ data: {
      code: `EVD-${pad(i)}`, title: pick(["GuardDuty status export", "Splunk onboarding report", "WAF association export", "Restore test report", "Access review attestation", "Vendor SOC 2 report", "Pentest report", "Patch compliance report", "DLP policy export", "Encryption config export"]) + ` #${i}`,
      kind: pick(["CONFIG_EXPORT", "REPORT", "TEST_RESULT", "ATTESTATION"]), collectedAt: daysAgo(int(5, 400)), expiresAt: chance(0.25) ? daysAgo(int(1, 60)) : daysAhead(int(30, 300)), verified: chance(0.7), departmentCode: pick(["SECENG", "CLOUD", "SOC", "GRC"]),
    } });
    evid.push(e.id);
  }

  // ── Coverage matrix ──
  // Applicability by asset type; scenario-driven statuses.
  const applicable: Record<string, string[]> = {
    AWS_ACCOUNT: ["IDENTITY", "VULN", "MONITORING", "WAF", "ENCRYPTION", "BACKUP", "NETWORK", "CONFIG", "IR"],
    APPLICATION: ["IDENTITY", "VULN", "MONITORING", "WAF", "ENCRYPTION", "DLP", "BACKUP", "CONFIG", "IR", "TESTING"],
    API: ["IDENTITY", "MONITORING", "WAF", "API_SEC", "ENCRYPTION", "TESTING"],
    ENDPOINT: ["IDENTITY", "ENDPOINT", "VULN", "MONITORING", "ENCRYPTION", "DLP", "CONFIG", "IR"],
    DATABASE: ["IDENTITY", "VULN", "MONITORING", "ENCRYPTION", "DLP", "BACKUP", "CONFIG", "IR"],
    INFRASTRUCTURE: ["IDENTITY", "VULN", "MONITORING", "NETWORK", "BACKUP", "CONFIG", "IR"],
    AI_WORKLOAD: ["IDENTITY", "MONITORING", "ENCRYPTION", "DLP", "CONFIG", "TESTING", "AI_GOV"],
  };
  const productFor: Record<string, string> = { IDENTITY: "SP-14", ENDPOINT: "SP-01", VULN: "SP-18", MONITORING: "SP-02", WAF: "SP-07", API_SEC: "SP-13", DLP: "SP-04", BACKUP: "SP-20", NETWORK: "SP-03", CONFIG: "SP-17", IR: "SP-19", TESTING: "SP-12", AI_GOV: "SP-16", ENCRYPTION: "" };
  const cells: any[] = [];
  let awsIdx = 0;
  for (const a of assetRows) {
    if (a.assetType === "AWS_ACCOUNT") awsIdx++;
    for (const [ck] of CAPS) {
      const app = applicable[a.assetType]?.includes(ck);
      let status = "GRAY";
      let note: string | null = null;
      if (!app) status = "GRAY";
      else {
        const r = rnd();
        status = r < 0.62 ? "GREEN" : r < 0.8 ? "AMBER" : r < 0.9 ? "RED" : "BLUE";
        // Scenarios
        if (a.assetType === "AWS_ACCOUNT" && ck === "MONITORING") status = awsIdx <= 61 ? (awsIdx % 9 === 0 ? "AMBER" : "GREEN") : awsIdx <= 92 ? "RED" : "BLUE";
        if (a.assetType === "AWS_ACCOUNT" && ck === "WAF" && !a.internetFacing) status = "GRAY";
        if (a.assetType === "ENDPOINT" && ck === "ENDPOINT") status = rnd() < 0.905 ? "GREEN" : "RED";
        if (a.assetType === "API" && ck === "API_SEC") status = !a.inInventory ? "BLUE" : rnd() < 0.6 ? "GREEN" : "RED";
        if (a.assetType === "AI_WORKLOAD" && ck === "AI_GOV") status = rnd() < 0.35 ? "GREEN" : rnd() < 0.5 ? "AMBER" : "RED";
        if (a.assetType === "DATABASE" && ck === "BACKUP") status = rnd() < 0.8 ? "GREEN" : "RED";
        if (status === "RED") note = "Control missing or failed last test";
        if (status === "BLUE") note = "Awaiting evidence";
        if (status === "AMBER") note = "Partially deployed or misconfigured";
      }
      cells.push({
        assetId: a.id, capabilityId: cap[ck], status, productId: app && productFor[ck] && status !== "RED" ? prod[productFor[ck]] : null,
        evidenceId: status === "GREEN" && chance(0.15) ? pick(evid) : null, note,
        naJustification: status === "GRAY" ? (app ? "Not internet-facing" : `Not applicable to ${a.assetType}`) : null, ownerName: status === "RED" ? "Control owner TBD" : null,
      });
    }
  }
  for (let i = 0; i < cells.length; i += 5000) await prisma.coverageCell.createMany({ data: cells.slice(i, i + 5000) });

  // ── Frameworks (catalogue). Only public documents are marked inCorpus. ──
  const FW: any[] = [
    ["BSP-MORB", "BSP Manual of Regulations for Banks", "2023", "COMPLIANCE", "Philippines", "PUBLIC", true, "Public regulation; 2023 edition as of 31 Dec 2023"],
    ["PH-DPA", "Data Privacy Act of 2012 (RA 10173)", "2012", "COMPLIANCE", "Philippines", "PUBLIC", true, "Public law"],
    ["NPC-ISSUANCES", "NPC circulars and IRR", "Various", "COMPLIANCE", "Philippines", "PUBLIC", false, "Public; not yet imported"],
    ["NIST-CSF", "NIST Cybersecurity Framework", "2.0", "GOVERNANCE", "International", "PUBLIC", false, "Public; import authorised copy to enable citations"],
    ["NIST-800-53", "NIST SP 800-53", "Rev. 5", "GOVERNANCE", "International", "PUBLIC", false, "Public; not yet imported"],
    ["NIST-800-30", "NIST SP 800-30", "Rev. 1", "GOVERNANCE", "International", "PUBLIC", false, "Public; not yet imported"],
    ["NIST-AI-RMF", "NIST AI Risk Management Framework", "1.0", "AI", "International", "PUBLIC", false, "Public; not yet imported"],
    ["NIST-SSDF", "NIST SSDF (SP 800-218)", "1.1", "TECHNICAL", "International", "PUBLIC", false, "Public; not yet imported"],
    ["ISO-27001", "ISO/IEC 27001", "2022", "GOVERNANCE", "International", "LICENSED", false, "Licensed standard: catalogue entry only"],
    ["ISO-27002", "ISO/IEC 27002", "2022", "GOVERNANCE", "International", "LICENSED", false, "Licensed standard: catalogue entry only"],
    ["ISO-27005", "ISO/IEC 27005", "2022", "GOVERNANCE", "International", "LICENSED", false, "Licensed"],
    ["ISO-31000", "ISO 31000", "2018", "GOVERNANCE", "International", "LICENSED", false, "Licensed"],
    ["ISO-42001", "ISO/IEC 42001", "2023", "AI", "International", "LICENSED", false, "Licensed"],
    ["ISO-23894", "ISO/IEC 23894", "2023", "AI", "International", "LICENSED", false, "Licensed"],
    ["ISO-22301", "ISO 22301", "2019", "RESILIENCE", "International", "LICENSED", false, "Licensed"],
    ["COBIT-2019", "COBIT 2019", "2019", "GOVERNANCE", "International", "PROPRIETARY", false, "ISACA proprietary"],
    ["CIS-CONTROLS", "CIS Controls", "v8.1", "TECHNICAL", "International", "PROPRIETARY", false, "CIS licence terms apply"],
    ["COSO-ERM", "COSO ERM", "2017", "GOVERNANCE", "International", "PROPRIETARY", false, "Proprietary"],
    ["PCI-DSS", "PCI DSS", "4.0.1", "COMPLIANCE", "International", "PROPRIETARY", false, "PCI SSC licence terms apply"],
    ["SOC2", "AICPA SOC 2 TSC", "2017 (rev. 2022)", "COMPLIANCE", "International", "PROPRIETARY", false, "AICPA proprietary"],
    ["OWASP-TOP10", "OWASP Top 10", "2021", "TECHNICAL", "International", "PUBLIC", false, "CC BY-SA; not yet imported"],
    ["OWASP-API", "OWASP API Security Top 10", "2023", "TECHNICAL", "International", "PUBLIC", false, "CC BY-SA; not yet imported"],
    ["OWASP-ASVS", "OWASP ASVS", "4.0.3", "TECHNICAL", "International", "PUBLIC", false, "Not yet imported"],
    ["OWASP-MASVS", "OWASP MASVS", "2.x", "TECHNICAL", "International", "PUBLIC", false, "Not yet imported"],
    ["OWASP-SAMM", "OWASP SAMM", "2.0", "TECHNICAL", "International", "PUBLIC", false, "Not yet imported"],
    ["OWASP-LLM", "OWASP Top 10 for LLM Applications", "2025", "AI", "International", "PUBLIC", false, "Not yet imported"],
    ["OWASP-AGENTIC", "OWASP Agentic Security guidance", "2025", "AI", "International", "PUBLIC", false, "Not yet imported"],
    ["MITRE-ATTACK", "MITRE ATT&CK", "v16", "TECHNICAL", "International", "PUBLIC", false, "Technique IDs used in Detection Coverage"],
    ["MITRE-D3FEND", "MITRE D3FEND", "1.0", "TECHNICAL", "International", "PUBLIC", false, "Not yet imported"],
    ["MITRE-ATLAS", "MITRE ATLAS", "2025", "AI", "International", "PUBLIC", false, "Not yet imported"],
    ["CSA-CCM", "CSA Cloud Controls Matrix", "4.0", "TECHNICAL", "International", "PROPRIETARY", false, "CSA licence terms"],
    ["AWS-WAF", "AWS Well-Architected (Security Pillar)", "2024", "TECHNICAL", "International", "PUBLIC", false, "Not yet imported"],
    ["AWS-SRA", "AWS Security Reference Architecture", "2024", "TECHNICAL", "International", "PUBLIC", false, "Not yet imported"],
    ["CIS-BENCH", "CIS Benchmarks", "Various", "TECHNICAL", "International", "PROPRIETARY", false, "CIS licence terms"],
    ["ZTA", "NIST SP 800-207 Zero Trust Architecture", "2020", "TECHNICAL", "International", "PUBLIC", false, "Not yet imported"],
    ["NIST-IR", "NIST SP 800-61 Incident Handling", "Rev. 3", "RESILIENCE", "International", "PUBLIC", false, "Not yet imported"],
    ["FAIR", "FAIR risk quantification", "3.0", "PROFESSIONAL", "International", "PROPRIETARY", false, "FAIR Institute"],
    ["SABSA", "SABSA", "2018", "PROFESSIONAL", "International", "PROPRIETARY", false, "Proprietary"],
    ["CERTS", "CISSP / CISM / CRISC / CISA / CCSP / CDPSE / CGEIT / AAISM bodies of knowledge", "Various", "PROFESSIONAL", "International", "PROPRIETARY", false, "Copyrighted study materials: private concept layer only, never cited or committed"],
  ];
  const fw: Record<string, string> = {};
  for (const [code, name, version, category, jur, lic, inCorpus, note] of FW)
    fw[code] = (await prisma.framework.create({ data: { code, name, version, category, jurisdiction: jur, licence: lic, inCorpus, sourceNote: note, effectiveDate: code === "BSP-MORB" ? new Date("2023-12-31") : code === "PH-DPA" ? new Date("2012-09-08") : null, reviewDate: daysAhead(int(30, 365)) } })).id;

  // Requirements from the public corpus only (titles paraphrased; full text lives in the indexed documents).
  const REQS: [string, string, string, string][] = [
    ["BSP-MORB", "Sec. 148", "Information technology risk management", "Banks shall manage IT risk commensurate with the complexity of their IT risk profile."],
    ["BSP-MORB", "App. 74", "IT risk management standards and guidelines", "Detailed IT risk management guidance referenced by Sec. 148."],
    ["BSP-MORB", "App. 75", "Information security", "Information security programme guidance (IT risk appendix)."],
    ["BSP-MORB", "App. 76", "IT project management / development, acquisition and change management", "IT risk appendix."],
    ["BSP-MORB", "App. 77", "IT operations", "IT risk appendix."],
    ["BSP-MORB", "App. 78", "IT outsourcing / vendor management", "IT risk appendix."],
    ["BSP-MORB", "App. 79", "Electronic products and services", "IT risk appendix."],
    ["PH-DPA", "Sec. 11", "General data privacy principles", "Transparency, legitimate purpose and proportionality."],
    ["PH-DPA", "Sec. 16", "Rights of the data subject", "Data subject rights."],
    ["PH-DPA", "Sec. 20", "Security of personal information", "Organisational, physical and technical security measures; breach notification."],
    ["PH-DPA", "Sec. 21", "Principle of accountability", "Responsibility for personal information transferred to third parties."],
  ];
  const req: Record<string, string> = {};
  for (const [f, ref, title, summary] of REQS) req[`${f}:${ref}`] = (await prisma.frameworkRequirement.create({ data: { frameworkId: fw[f], ref, title, summary } })).id;

  // Controls (internal library) and multi-framework mappings.
  const CONTROLS: [string, string, string, string, string[]][] = [
    ["CTL-IAM-01", "Multi-factor authentication for privileged and remote access", "Identity", "IDENTITY", ["BSP-MORB:App. 75", "PH-DPA:Sec. 20"]],
    ["CTL-LOG-01", "Centralised security logging and monitoring", "Security Operations", "MONITORING", ["BSP-MORB:App. 75", "BSP-MORB:App. 77"]],
    ["CTL-VUL-01", "Risk-based vulnerability remediation within SLA", "Vulnerability Management", "VULN", ["BSP-MORB:App. 75", "BSP-MORB:Sec. 148"]],
    ["CTL-CRY-01", "Encryption of personal and financial data at rest and in transit", "Data Protection", "ENCRYPTION", ["BSP-MORB:App. 75", "PH-DPA:Sec. 20"]],
    ["CTL-TPR-01", "Due diligence and periodic assessment of IT service providers", "Third-Party", "", ["BSP-MORB:App. 78", "PH-DPA:Sec. 21"]],
    ["CTL-BCP-01", "Backup and periodic restore testing", "Resilience", "BACKUP", ["BSP-MORB:App. 77"]],
    ["CTL-CHG-01", "Change management with security review", "Engineering", "CONFIG", ["BSP-MORB:App. 76"]],
    ["CTL-EBK-01", "Security of electronic banking channels", "Application Security", "WAF", ["BSP-MORB:App. 79", "BSP-MORB:App. 75"]],
    ["CTL-IR-01", "Incident response and breach notification", "Incident Response", "IR", ["BSP-MORB:App. 75", "PH-DPA:Sec. 20"]],
    ["CTL-PRV-01", "Privacy principles in processing design", "Privacy", "", ["PH-DPA:Sec. 11", "PH-DPA:Sec. 16"]],
    ["CTL-API-01", "API inventory and API security testing", "API Security", "API_SEC", ["BSP-MORB:App. 79", "BSP-MORB:App. 75"]],
    ["CTL-AI-01", "AI use-case risk assessment and guardrails", "AI Security", "AI_GOV", []],
  ];
  const ctl: Record<string, string> = {};
  for (const [code, name, domain, capKey, maps] of CONTROLS) {
    const c = await prisma.securityControl.create({ data: { code, name, domain, description: name, capabilityId: capKey ? cap[capKey] : null } });
    ctl[code] = c.id;
    for (const m of maps) await prisma.controlMapping.create({ data: { controlId: c.id, requirementId: req[m] } });
    for (let k = 0; k < 3; k++)
      await prisma.controlAssessment.create({ data: { controlId: c.id, assessedAt: daysAgo(int(10, 360)), result: pick(["PASS", "PASS", "PARTIAL", "FAIL", "NO_EVIDENCE"]), assessor: pick(["GRC", "Internal Audit", "Assurance"]), evidenceId: chance(0.6) ? pick(evid) : null } });
  }

  // Regulatory obligations (scenario: missing evidence for regulatory controls).
  const OBL: [string, string, string, string, string][] = [
    ["Maintain IT risk management framework commensurate with IT profile", "BSP MORB 2023", "MORB Sec. 148", "BSP-MORB:Sec. 148", "PARTIAL"],
    ["Information security programme and controls", "BSP MORB 2023", "MORB App. 75", "BSP-MORB:App. 75", "PARTIAL"],
    ["IT operations: backup, recovery and capacity", "BSP MORB 2023", "MORB App. 77", "BSP-MORB:App. 77", "NON_COMPLIANT"],
    ["IT outsourcing and vendor oversight", "BSP MORB 2023", "MORB App. 78", "BSP-MORB:App. 78", "PARTIAL"],
    ["Electronic products and services security", "BSP MORB 2023", "MORB App. 79", "BSP-MORB:App. 79", "COMPLIANT"],
    ["Change and project management controls", "BSP MORB 2023", "MORB App. 76", "BSP-MORB:App. 76", "COMPLIANT"],
    ["Security measures for personal information", "RA 10173", "DPA Sec. 20", "PH-DPA:Sec. 20", "PARTIAL"],
    ["Breach notification readiness", "RA 10173", "DPA Sec. 20(f)", "PH-DPA:Sec. 20", "NOT_ASSESSED"],
    ["Accountability for third-party processing", "RA 10173", "DPA Sec. 21", "PH-DPA:Sec. 21", "PARTIAL"],
    ["Data subject rights handling", "RA 10173", "DPA Sec. 16", "PH-DPA:Sec. 16", "COMPLIANT"],
    ["General privacy principles in processing", "RA 10173", "DPA Sec. 11", "PH-DPA:Sec. 11", "COMPLIANT"],
  ];
  let oi = 1;
  for (const [title, source, citation, r, status] of OBL)
    await prisma.regulatoryObligation.create({ data: { code: `OBL-${pad(oi++)}`, title, source, citation, requirementId: req[r], ownerName: pick(["GRC Officer", "DPO", "CISO"]), status, evidenceStatus: status === "COMPLIANT" ? "AVAILABLE" : pick(["MISSING", "EXPIRED", "AVAILABLE"]), lastAssessedAt: status === "NOT_ASSESSED" ? null : daysAgo(int(20, 300)) } });

  // ── SLA policy (configurable 5-day SLA for critical in the demo) ──
  const SLA = [["CRITICAL", 5, "BUSINESS"], ["HIGH", 15, "BUSINESS"], ["MEDIUM", 45, "CALENDAR"], ["LOW", 90, "CALENDAR"]] as const;
  for (const [severity, days, calendar] of SLA)
    await prisma.slaPolicy.create({ data: { severity, days, calendar, startEvent: "DETECTED", pauseConditions: ["Approved change freeze", "Vendor patch unavailable (documented)"], reopenResets: true, validationRule: "Rescan confirms fix; ticket closed by a person other than the remediator" } });

  // ── Vulnerabilities (500) ──
  const TEAMS = ["ITINFRA", "CLOUD", "DIGITAL", "CORE", "EUC"];
  const ROOT = ["CHANGE_FREEZE", "VENDOR_PATCH_UNAVAILABLE", "OWNER_UNCLEAR", "TESTING_BACKLOG", "LEGACY_SYSTEM", "TICKET_ROUTING_DELAY"];
  const WEAK = ["Outdated OpenSSL", "Log4j residual", "TLS 1.0 enabled", "Missing OS patch", "Weak cipher suites", "Exposed admin interface", "Outdated Java runtime", "Default credentials", "Unpatched Chrome", "S3 bucket public ACL", "IMDSv1 enabled", "Outdated nginx", "SQL injection (app)", "Broken object level authorization", "Vulnerable npm package"];
  const vulnAssets = assetRows.filter((a) => ["ENDPOINT", "APPLICATION", "API", "AWS_ACCOUNT", "INFRASTRUCTURE", "DATABASE"].includes(a.assetType));
  const vulns: any[] = [];
  for (let i = 1; i <= 500; i++) {
    const a = pick(vulnAssets);
    const sev = pick(["CRITICAL", "HIGH", "HIGH", "MEDIUM", "MEDIUM", "MEDIUM", "LOW"]);
    const cvss = sev === "CRITICAL" ? 9 + rnd() : sev === "HIGH" ? 7 + rnd() * 2 : sev === "MEDIUM" ? 4 + rnd() * 3 : 1 + rnd() * 3;
    const kev = sev === "CRITICAL" ? chance(0.4) : chance(0.05);
    const epss = Math.min(0.97, kev ? 0.4 + rnd() * 0.5 : rnd() * 0.3);
    const detected = daysAgo(int(1, 360));
    const sla = SLA.find((s) => s[0] === sev)!;
    const due = addDays(detected, sla[1], sla[2]);
    const team = a.assetType === "AWS_ACCOUNT" ? "CLOUD" : a.assetType === "ENDPOINT" ? "EUC" : a.assetType === "API" || a.assetType === "APPLICATION" ? pick(["DIGITAL", "CORE"]) : pick(TEAMS);
    // Scenario: missed SLAs, concentrated in DIGITAL and CORE due to change freezes and testing backlog.
    const slowTeam = team === "DIGITAL" || team === "CORE";
    const age = (NOW.getTime() - detected.getTime()) / 86400000;
    let status = "OPEN"; let remediatedAt: Date | null = null; let verifiedAt: Date | null = null;
    if (age > 10 && chance(slowTeam ? 0.62 : 0.8)) {
      const slaDays = (due.getTime() - detected.getTime()) / 86400000;
      const fixDays = Math.max(1, Math.round(slaDays * (slowTeam ? 0.6 + rnd() * 1.2 : 0.3 + rnd() * 0.9)));
      remediatedAt = new Date(detected.getTime() + Math.min(fixDays, age - 1) * 86400000);
      status = chance(0.8) ? "VERIFIED" : "REMEDIATED";
      if (status === "VERIFIED") verifiedAt = new Date(remediatedAt.getTime() + 2 * 86400000);
    } else if (chance(0.25)) status = "IN_PROGRESS";
    if (chance(0.03)) status = "RISK_EXCEPTION";
    const reopened = chance(0.08) ? int(1, 3) : 0;
    if (reopened && status !== "VERIFIED") status = "REOPENED";
    const late = (remediatedAt ?? NOW) > due;
    const weak = pick(WEAK);
    vulns.push({
      code: `VUL-${pad(i, 4)}`, title: `${weak} on ${a.code}`, cve: chance(0.75) ? `CVE-20${int(19, 26)}-${int(1000, 49999)}` : null, cvss: Math.round(cvss * 10) / 10, epss: Math.round(epss * 1000) / 1000, kev, severity: sev,
      assetId: a.id, departmentId: dept[team], jiraKey: `SEC-${1000 + i}`, status, detectedAt: detected, slaDueAt: due, remediatedAt, verifiedAt, reopenedCount: reopened,
      rootCause: late ? pick(slowTeam ? ["CHANGE_FREEZE", "TESTING_BACKLOG", "TESTING_BACKLOG", "OWNER_UNCLEAR"] : ROOT) : null, recurrenceKey: `${weak}:${a.assetType}`,
      priorityScore: vulnPriority({ cvss, epss, kev, assetCriticality: a.criticality, internetFacing: a.internetFacing }), source: pick(["SCANNER", "SCANNER", "PENTEST", "BUG_BOUNTY", "CSPM"]),
    });
  }
  await prisma.vulnerability.createMany({ data: vulns });

  // ── Findings (gap analysis) ──
  const CLASSES = ["MISSING_CONTROL", "PARTIAL_IMPLEMENTATION", "INEFFECTIVE_CONTROL", "MISCONFIGURATION", "VISIBILITY_GAP", "PROCESS_GAP", "GOVERNANCE_GAP", "TECHNOLOGY_GAP", "STAFFING_GAP", "EVIDENCE_GAP", "UNKNOWN"];
  const userIds = Object.values(user);
  const FINDINGS: any[] = [
    ["GuardDuty not enabled in 37 AWS accounts (9 production)", "Cloud Security", "VISIBILITY_GAP", "VERIFIED", "CRITICAL", "SVC-API", ["MORB App. 75"], "Enable GuardDuty organisation-wide via delegated administrator; route findings to Splunk.", "AWS_ACCOUNT", 10],
    ["39 AWS accounts not forwarding CloudTrail to SIEM", "Security Operations", "VISIBILITY_GAP", "VERIFIED", "HIGH", "SVC-PAY", ["MORB App. 75", "MORB App. 77"], "Onboard remaining accounts to Splunk via the organisation trail.", "AWS_ACCOUNT", 15],
    ["38 shadow APIs not in the official API inventory", "API Security", "GOVERNANCE_GAP", "VERIFIED", "HIGH", "SVC-API", ["MORB App. 79"], "Reconcile Traceable discovery with the API catalogue; assign owners; block unregistered routes at the gateway.", "API", 20],
    ["14 internet-facing production accounts without WAF", "Application Security", "MISSING_CONTROL", "VERIFIED", "HIGH", "SVC-WEB", ["MORB App. 79", "MORB App. 75"], "Associate AWS WAF managed rule sets with all public ALBs and API Gateways.", "AWS_ACCOUNT", 8],
    ["Restore tests not performed for 4 production databases", "Resilience", "PROCESS_GAP", "VERIFIED", "HIGH", "SVC-CORE", ["MORB App. 77"], "Schedule quarterly restore tests with evidence capture.", "DATABASE", 10],
    ["8 of 12 production AI workloads lack guardrails and risk assessment", "AI Security", "GOVERNANCE_GAP", "VERIFIED", "HIGH", "SVC-AI", [], "Complete AI risk assessments; enable Bedrock Guardrails; route through AI Gateway.", "AI_WORKLOAD", 25],
    ["Inline DLP capability purchased but disabled (Netskope)", "Data Protection", "PARTIAL_IMPLEMENTATION", "VERIFIED", "MEDIUM", "SVC-MOB", ["DPA Sec. 20"], "Enable Netskope inline DLP for web and SaaS; align policies with Proofpoint.", "ENDPOINT", 15],
    ["190 endpoints without EDR agent", "Endpoint Security", "MISSING_CONTROL", "VERIFIED", "HIGH", null, ["MORB App. 75"], "Deploy Falcon to unprotected endpoints; enforce via Intune compliance policy.", "ENDPOINT", 7],
    ["Privileged Identity Management not enabled for 12 cloud admin roles", "Identity", "MISCONFIGURATION", "VERIFIED", "HIGH", "SVC-CORE", ["MORB App. 75", "DPA Sec. 20"], "Enable Entra PIM with approval and time-bound activation.", "AWS_ACCOUNT", 5],
    ["No evidence of encryption at rest for 6 databases", "Data Protection", "EVIDENCE_GAP", "EVIDENCE_GAP", "MEDIUM", "SVC-LOAN", ["DPA Sec. 20"], "Collect KMS configuration exports; verify encryption status.", "DATABASE", 3],
    ["Vendor assessments overdue for 9 vendors including 5 tier-1", "Third-Party", "PROCESS_GAP", "VERIFIED", "HIGH", "SVC-PAY", ["MORB App. 78", "DPA Sec. 21"], "Complete overdue assessments; escalate tier-1 vendors to the outsourcing committee.", null, 30],
    ["2 outsourcing arrangements lack right-to-audit clause", "Third-Party", "GOVERNANCE_GAP", "VERIFIED", "MEDIUM", "SVC-ONB", ["MORB App. 78"], "Amend contracts at renewal to include audit rights.", null, 20],
    ["Critical vulnerability SLA met in only about half of cases", "Vulnerability Management", "PROCESS_GAP", "VERIFIED", "HIGH", "SVC-MOB", ["MORB App. 75"], "Pre-approved emergency change path for critical patches; testing capacity for Digital and Core teams.", "APPLICATION", 30],
    ["Recovery test for card processing failed RTO", "Resilience", "INEFFECTIVE_CONTROL", "VERIFIED", "CRITICAL", "SVC-CARD", ["MORB App. 77"], "Remediate failover runbook; retest within 60 days.", "APPLICATION", 20],
    ["Security monitoring coverage of AI workloads unknown", "AI Security", "UNKNOWN", "EVIDENCE_GAP", "MEDIUM", "SVC-AI", [], "Collect logging configuration for AI workloads; confirm SIEM ingestion.", "AI_WORKLOAD", 5],
    ["Duplicate endpoint management tools (Intune and ManageEngine)", "Security Management", "TECHNOLOGY_GAP", "VERIFIED", "LOW", null, [], "Consolidate on Intune; retire ManageEngine at renewal.", "ENDPOINT", 40],
    ["SOC lacks cloud detection engineer", "Security Operations", "STAFFING_GAP", "VERIFIED", "MEDIUM", null, ["MORB App. 75"], "Hire or upskill one cloud detection engineer.", null, 60],
    ["Breach notification procedure not tested in 18 months", "Data Privacy", "PROCESS_GAP", "EVIDENCE_GAP", "MEDIUM", "SVC-ONB", ["DPA Sec. 20"], "Run tabletop exercise including NPC notification timeline.", null, 10],
  ];
  const findingIds: string[] = [];
  let fi = 1;
  for (const f of FINDINGS) {
    const [title, domain, cls, ver, sev, s, refs, rec, assetType, effort] = f;
    const row = await prisma.finding.create({ data: {
      code: `FND-${pad(fi++)}`, title, description: `${title}. Identified in the Q4 synthetic gap assessment.`, domain, classification: cls, verification: ver, severity: sev,
      businessImpact: sev === "CRITICAL" ? "Could disrupt a critical customer service or lead to undetected compromise; regulatory exposure." : "Increases likelihood of undetected or prolonged security events.",
      businessServiceId: s ? svc[s] : null, riskOwnerId: s && ["SVC-PAY", "SVC-CARD"].includes(s) ? U("payowner@demo.bank") : U("bizowner@demo.bank"), technicalOwnerId: pick([U("infrasec@demo.bank"), U("appsec@demo.bank"), U("architect@demo.bank")]),
      regulatoryRefs: refs, recommendation: rec, effortDays: effort, dueDate: daysAhead(int(-20, 90)), status: pick(["OPEN", "OPEN", "IN_PROGRESS", "IN_PROGRESS", "REMEDIATED"]),
      validation: "Re-test control and attach evidence; independent validation by Assurance.", source: "ASSESSMENT",
    } });
    findingIds.push(row.id);
    if (assetType) {
      const pool = byType(assetType); const linked = new Set<string>();
      for (let k = 0; k < Math.min(5, pool.length); k++) linked.add(pick(pool).id);
      await prisma.findingAsset.createMany({ data: [...linked].map((assetId) => ({ findingId: row.id, assetId })) });
    }
    if (ver === "VERIFIED") await prisma.findingEvidence.create({ data: { findingId: row.id, evidenceId: pick(evid) } });
  }
  // More generated findings to populate the heatmap.
  for (let i = 0; i < 42; i++) {
    const cls = pick(CLASSES); const s = pick(svcCodes);
    const row = await prisma.finding.create({ data: {
      code: `FND-${pad(fi++)}`, title: `${pick(["Weak", "Missing", "Inconsistent", "Undocumented", "Untested"])} ${pick(["access review", "logging", "hardening baseline", "key rotation", "segmentation", "secrets management", "session timeout", "backup retention"])} on ${s.slice(4)}`,
      description: "Generated synthetic finding.", domain: pick(["Identity", "Cloud Security", "Application Security", "Infrastructure", "Data Protection", "Security Operations"]), classification: cls,
      verification: cls === "EVIDENCE_GAP" || cls === "UNKNOWN" ? "EVIDENCE_GAP" : "VERIFIED", severity: pick(["HIGH", "MEDIUM", "MEDIUM", "LOW", "CRITICAL"]), businessImpact: "Moderate impact on service security posture.",
      businessServiceId: svc[s], riskOwnerId: U("bizowner@demo.bank"), technicalOwnerId: pick(userIds), regulatoryRefs: chance(0.5) ? [pick(["MORB App. 75", "MORB App. 77", "DPA Sec. 20"])] : [],
      recommendation: "Implement and evidence the control.", effortDays: int(2, 30), dueDate: daysAhead(int(-40, 120)), status: pick(["OPEN", "IN_PROGRESS", "REMEDIATED", "VALIDATED", "CLOSED"]), validation: "Evidence review", source: pick(["ASSESSMENT", "AUDIT", "SCAN"]),
    } });
    findingIds.push(row.id);
    await prisma.findingAsset.create({ data: { findingId: row.id, assetId: pick(assetRows.filter((a) => a.businessServiceId === svc[s])).id } }).catch(() => undefined);
  }

  // ── Risks (100) ──
  const RISK_T = ["Ransomware disrupts core banking", "Account takeover on mobile banking", "Payment fraud via API abuse", "Cloud misconfiguration exposes customer data", "Third-party breach of eKYC provider", "Insider data exfiltration", "DDoS on internet banking", "Undetected compromise in unmonitored AWS accounts", "AI assistant leaks personal data", "Failed recovery of card processing", "Privileged access misuse", "Supply-chain compromise in open-source libraries", "Phishing leads to credential theft", "Regulatory sanction for late breach notification", "Shadow API exploited"];
  const CATS = ["Cyber", "Technology", "Third-party", "Data privacy", "Resilience", "AI"];
  const riskOwners = [U("ciso@demo.bank"), U("bizowner@demo.bank"), U("payowner@demo.bank"), U("grc@demo.bank"), U("dpo@demo.bank"), U("director@demo.bank")];
  const riskIds: string[] = [];
  for (let i = 1; i <= 100; i++) {
    const L = int(2, 5), I = int(2, 5);
    const eff = pick(["EFFECTIVE", "PARTIALLY_EFFECTIVE", "PARTIALLY_EFFECTIVE", "INEFFECTIVE"]) as any;
    const sc = scoreRisk({ likelihood: L, impact: I, controlEffectiveness: eff });
    const r = await prisma.risk.create({ data: {
      code: `RSK-${pad(i)}`, title: i <= RISK_T.length ? RISK_T[i - 1] : `${pick(RISK_T)} (${pick(svcCodes).slice(4)})`, description: "Synthetic enterprise cybersecurity risk.", category: pick(CATS),
      inherentLikelihood: L, inherentImpact: I, inherentScore: sc.inherentScore, existingControls: pick(["EDR, MFA, SIEM", "WAF, API gateway", "Vendor due diligence", "Backups, DR site", "DLP, encryption"]),
      controlEffectiveness: eff, residualLikelihood: sc.residualLikelihood, residualImpact: sc.residualImpact, residualScore: sc.residualScore, targetScore: Math.max(2, Math.min(sc.residualScore, int(4, 8))),
      appetite: pick(["LOW", "LOW", "MODERATE"]), treatment: pick(["MITIGATE", "MITIGATE", "MITIGATE", "ACCEPT", "TRANSFER"]), status: pick(["OPEN", "OPEN", "MONITORING", "CLOSED"]),
      ownerId: pick(riskOwners), departmentId: pick([dept.CISO, dept.GRC, dept.DIGITAL, dept.PAYMENTS, dept.SECENG, dept.CLOUD]), businessServiceId: svc[pick(svcCodes)], reviewDate: daysAhead(int(-30, 180)),
    } });
    riskIds.push(r.id);
    // History: residual score 3 months ago, to show increases and decreases.
    await prisma.riskHistory.create({ data: { riskId: r.id, residualScore: Math.max(1, Math.min(25, sc.residualScore + int(-4, 4))), changedBy: "seed", note: "Quarterly review", createdAt: daysAgo(90) } });
  }

  // ── Risk acceptances (scenario: expired acceptances) ──
  const ACC_STATUSES = ["SUBMITTED", "SECURITY_REVIEW", "RISK_REVIEW", "BUSINESS_APPROVAL", "APPROVED", "APPROVED", "PERIODIC_REVIEW", "EXPIRED", "EXPIRED", "EXPIRED", "REJECTED", "CLOSED"];
  for (let i = 0; i < ACC_STATUSES.length; i++) {
    const st = ACC_STATUSES[i];
    const pay = i % 2 === 0;
    await prisma.riskAcceptance.create({ data: {
      code: `RA-${pad(i + 1)}`, riskId: riskIds[i * 3], findingId: i < 6 ? findingIds[i] : null, requesterId: pick([U("infrasec@demo.bank"), U("appsec@demo.bank"), U("vulnmgr@demo.bank")]),
      businessOwnerId: pay ? U("payowner@demo.bank") : U("bizowner@demo.bank"), justification: "Legacy dependency prevents remediation before the next release window.",
      compensatingControls: "Network segmentation, additional SIEM alerting, weekly review.", expiresAt: st === "EXPIRED" ? daysAgo(int(5, 90)) : daysAhead(int(30, 180)), status: st,
    } });
  }

  // ── Remediation tasks ──
  for (let i = 1; i <= 40; i++)
    await prisma.remediationTask.create({ data: { code: `TSK-${pad(i)}`, title: `Remediate ${pick(["finding", "audit issue", "vulnerability cluster"])} #${i}`, sourceType: pick(["FINDING", "AUDIT", "VULNERABILITY"]), findingId: pick(findingIds), assigneeId: pick(userIds), dueDate: daysAhead(int(-20, 60)), status: pick(["OPEN", "IN_PROGRESS", "DONE"]) } });

  // ── Audit findings (50) ──
  for (let i = 1; i <= 50; i++) {
    const st = pick(["OPEN", "IN_PROGRESS", "PENDING_VALIDATION", "CLOSED", "CLOSED", "OVERDUE"]);
    await prisma.auditFinding.create({ data: {
      code: `AUD-${pad(i)}`, title: `${pick(["User access review", "Patch management", "Backup testing", "Vendor oversight", "Change management", "Log retention", "Privileged access", "Incident reporting"])} ${pick(["exceptions", "gaps", "not evidenced", "delays"])}`,
      auditName: pick(["IA IT General Controls 2026", "External Audit FY2025", "BSP IT Examination 2025", "IA Cloud Review 2026"]), auditorType: pick(["INTERNAL", "INTERNAL", "EXTERNAL", "BSP_EXAMINATION"]), severity: pick(["HIGH", "MEDIUM", "MEDIUM", "LOW"]), status: st,
      issuedAt: daysAgo(int(30, 400)), dueDate: st === "OVERDUE" ? daysAgo(int(5, 90)) : daysAhead(int(-10, 150)), ownerName: pick(["Infra Lead", "Cloud Lead", "GRC Officer", "SOC Manager"]),
      departmentId: pick([dept.ITINFRA, dept.CLOUD, dept.GRC, dept.SOC, dept.DIGITAL]), regulatoryRef: chance(0.5) ? pick(["MORB App. 75", "MORB App. 77", "MORB App. 78"]) : null, repeatFinding: chance(0.2),
    } });
  }

  // ── Policies ──
  const POL = ["Information Security Policy", "Acceptable Use", "Access Control Standard", "Cryptography Standard", "Vulnerability Management Standard", "Incident Response Plan", "Third-Party Security Standard", "Cloud Security Standard", "Secure SDLC Standard", "Data Classification", "Privacy Policy", "AI Acceptable Use", "Business Continuity Policy", "Logging and Monitoring Standard"];
  for (let i = 0; i < POL.length; i++)
    await prisma.policy.create({ data: { code: `POL-${pad(i + 1)}`, title: POL[i], version: `${int(1, 4)}.${int(0, 9)}`, ownerName: pick(["CISO", "GRC Officer", "DPO"]), status: i === 11 ? "DRAFT" : i === 7 ? "UNDER_REVIEW" : chance(0.15) ? "EXPIRED" : "APPROVED", approvedAt: daysAgo(int(30, 500)), nextReviewAt: daysAhead(int(-60, 300)), exceptions: int(0, 6) } });

  // ── Privacy processing activities ──
  const PA = ["Customer onboarding eKYC", "Mobile banking transactions", "Loan credit scoring", "Contact centre recordings", "Marketing analytics", "Employee payroll", "CCTV in branches", "AI assistant chat logs", "Fraud monitoring", "Collections"];
  for (let i = 0; i < PA.length; i++)
    await prisma.dataProcessingActivity.create({ data: { code: `PA-${pad(i + 1)}`, name: PA[i], dataCategories: ["Name", "Contact", pick(["Government ID", "Account data", "Voice", "Biometrics", "Salary"])], sensitivePI: chance(0.5), lawfulBasis: pick(["Contract", "Legal obligation", "Consent", "Legitimate interest"]), piaStatus: i === 7 || i === 4 ? "NOT_STARTED" : pick(["COMPLETED", "COMPLETED", "DUE"]), retention: pick(["5 years", "10 years", "1 year", "Not defined"]), thirdPartySharing: chance(0.4), ownerName: pick(["Digital Head", "HR Head", "Ops Head"]) } });

  // ── BCP plans (scenario: incomplete recovery testing) ──
  let bi = 1;
  for (const code of svcCodes) {
    const tested = chance(0.6);
    await prisma.bcpPlan.create({ data: { code: `BCP-${pad(bi++)}`, businessServiceId: svc[code], rtoHours: pick([2, 4, 8, 24]), rpoHours: pick([0, 1, 4, 24]), lastTestedAt: tested ? daysAgo(int(30, 500)) : null, testResult: code === "SVC-CARD" ? "FAILED" : tested ? pick(["PASSED", "PASSED", "PARTIAL"]) : "NOT_TESTED", nextTestDue: daysAhead(int(-60, 200)) } });
  }

  // ── AI use cases (scenario: unassessed AI applications) ──
  const AIU = ["Customer chat assistant", "Fraud anomaly scoring", "Credit decision support", "Document OCR for onboarding", "Call summarisation", "Code assistant for developers", "Marketing copy generator", "AML alert triage", "HR resume screening", "IT helpdesk bot", "Collections propensity model", "Complaint classifier", "Voice biometrics", "Treasury forecasting", "Security alert summariser", "Contract review assistant", "Translation service", "Knowledge search", "Spend analytics", "Meeting notes assistant"];
  for (let i = 0; i < AIU.length; i++)
    await prisma.aiUseCase.create({ data: { code: `AIU-${pad(i + 1)}`, name: AIU[i], businessOwner: pick(["Digital Head", "Risk Head", "Ops Head", "HR Head", "IT Head"]), model: pick(["Bedrock Claude", "Bedrock Titan", "In-house ML", "SaaS vendor model"]), riskTier: [1, 2, 7, 8, 12].includes(i) ? "HIGH" : pick(["MEDIUM", "LOW"]), dataClassification: pick(["CONFIDENTIAL", "RESTRICTED", "INTERNAL"]), governanceStatus: i < 7 ? "ASSESSED" : i < 10 ? "IN_REVIEW" : "UNASSESSED", guardrails: i < 6, humanOversight: i < 9 } });

  // ── Maturity (custom internal 0-5 scale; null = Unknown) ──
  const DOMAINS = ["Governance", "Risk Management", "Asset Management", "Identity and Access", "Data Protection", "Security Operations", "Vulnerability Management", "Application Security", "Cloud Security", "Third-Party Risk", "Incident Response", "Resilience", "AI Security", "Security Culture"];
  for (const d of DOMAINS) {
    for (let q = 0; q < 4; q++) {
      const base = int(1, 3);
      await prisma.maturityAssessment.create({ data: { domain: d, current: d === "AI Security" && q === 3 ? null : Math.min(5, base + (q >= 2 ? 1 : 0)), target: 4, assessedAt: daysAgo(90 * (3 - q) + 5), evidenceNote: d === "AI Security" && q === 3 ? "Insufficient evidence: no AI risk assessments for 10 use cases" : "Control testing and interviews (synthetic)", improvement: `Raise ${d} to Measured (4)`, ownerName: pick(["CISO", "Security Director", "GRC Officer"]), targetDate: daysAhead(int(180, 720)) } });
    }
  }
  const DEPT_M = ["SOC", "SECENG", "APPSEC", "CLOUD", "IAM", "GRC", "PRIVACY"];
  for (const d of DEPT_M) await prisma.maturityAssessment.create({ data: { domain: "Department overall", departmentId: dept[d], current: int(1, 4), target: 4, assessedAt: daysAgo(5), evidenceNote: "Department self-assessment validated by GRC (synthetic)", improvement: "Department improvement plan", ownerName: "Department head", targetDate: daysAhead(365) } });

  // ── Budget (PHP) ──
  const BCATS = ["PRODUCTS", "PERSONNEL", "PROFESSIONAL_SERVICES", "TRAINING", "CLOUD_SECURITY", "RENEWALS"];
  for (const fy of [2025, 2026, 2027]) for (const c of BCATS) {
    const planned = { PRODUCTS: 95, PERSONNEL: 120, PROFESSIONAL_SERVICES: 35, TRAINING: 8, CLOUD_SECURITY: 22, RENEWALS: 60 }[c]! * 1_000_000 * (1 + (fy - 2025) * 0.08);
    const actual = fy === 2027 ? 0 : planned * (fy === 2025 ? 0.97 : 0.86 + rnd() * 0.12);
    await prisma.budgetLine.create({ data: { fiscalYear: fy, category: c, plannedPhp: Math.round(planned), actualPhp: Math.round(actual), departmentId: dept.CISO } });
  }

  // ── Investments ──
  const INV: any[] = [
    ["INV-001", "Organisation-wide GuardDuty and log onboarding", "PROPOSED", "B_OPTIMIZE", 3.5, "Monitoring blind spots in 37-39 AWS accounts", "FND-001", 25_000_000, 0.3, 0.1, 9_000_000],
    ["INV-002", "API security expansion and inventory reconciliation", "IN_REVIEW", "B_OPTIMIZE", 4.2, "Shadow APIs and partial API instrumentation", "FND-003", 40_000_000, 0.25, 0.08, 12_600_000],
    ["INV-003", "Cloud detection engineer (2 FTE)", "PROPOSED", "C_PEOPLE_PROCESS", 7.0, "SOC lacks cloud detection skills", "FND-017", null, null, null, 21_000_000],
    ["INV-004", "New AI security posture management platform", "PROPOSED", "D_NEW_TECH", 9.0, "AI workloads without guardrails", "FND-006", null, null, null, null],
    ["INV-005", "Card processing DR remediation", "APPROVED", "B_OPTIMIZE", 12.0, "Failed RTO in recovery test", "FND-014", 150_000_000, 0.1, 0.03, 36_000_000],
  ];
  const invIds: string[] = [];
  for (const [code, title, status, option, amt, problem, f, sle, aroB, aroA, tco] of INV)
    invIds.push((await prisma.investment.create({ data: { code, title, status, option, amountPhp: amt * 1_000_000, problem, gapFindingCode: f, slePhp: sle, aroBefore: aroB, aroAfter: aroA, tco3yPhp: tco } })).id);

  // ── Roadmap (3-5 year strategy) ──
  const RM: [string, string, number, number, string, number][] = [
    ["Full AWS monitoring coverage", "Visibility", 2027, 1, "IN_PROGRESS", 35], ["API inventory and runtime protection", "Application", 2027, 2, "PLANNED", 10], ["Zero Trust access for staff", "Identity", 2027, 4, "PLANNED", 0],
    ["AI governance programme", "AI", 2027, 1, "AT_RISK", 15], ["DLP consolidation", "Data", 2027, 3, "PLANNED", 0], ["Tested recovery for all tier-1 services", "Resilience", 2027, 2, "IN_PROGRESS", 40],
    ["Security data lake", "Visibility", 2028, 2, "PLANNED", 0], ["Continuous control monitoring", "Governance", 2028, 4, "PLANNED", 0], ["Post-quantum crypto readiness", "Data", 2029, 4, "PLANNED", 0],
    ["MFA everywhere (customers and staff)", "Identity", 2026, 4, "DONE", 100], ["EDR full coverage", "Endpoint", 2026, 3, "AT_RISK", 90],
  ];
  for (const [title, theme, year, quarter, status, progress] of RM) await prisma.roadmapItem.create({ data: { title, theme, year, quarter, status, progress, ownerName: pick(["CISO", "Security Director", "Cloud Lead"]), investmentId: title.includes("AWS") ? invIds[0] : title.includes("API") ? invIds[1] : null } });

  // ── Incidents, threat intel, detection, testing ──
  for (let i = 1; i <= 36; i++) {
    const det = daysAgo(int(1, 360)); const st = pick(["OPEN", "CONTAINED", "RESOLVED", "CLOSED", "CLOSED"]);
    await prisma.incident.create({ data: { code: `INC-${pad(i)}`, title: `${pick(["Phishing campaign", "Malware on endpoint", "Suspicious cloud API activity", "Credential stuffing", "DDoS attempt", "Data leakage via email", "Unauthorised access attempt", "Fraudulent transfers"])} #${i}`, category: pick(["Phishing", "Malware", "Cloud", "Account takeover", "DDoS", "Data loss"]), severity: pick(["SEV1", "SEV2", "SEV3", "SEV3", "SEV4"]), status: st, detectedAt: det, containedAt: st !== "OPEN" ? new Date(det.getTime() + int(1, 48) * 3600000) : null, resolvedAt: ["RESOLVED", "CLOSED"].includes(st) ? new Date(det.getTime() + int(2, 20) * 86400000) : null, businessServiceId: svc[pick(svcCodes)], lead: pick(["Paolo Garcia", "Lea Mendoza"]), summary: "Synthetic incident record.", reportableToBsp: chance(0.15) } });
  }
  const TI = ["Ransomware group targeting SEA banks", "Mobile banking trojan campaign", "Phishing kit impersonating PH banks", "Exploitation of VPN appliance CVE", "Cloud credential theft via CI/CD", "Prompt-injection attacks on bank chatbots"];
  for (let i = 0; i < TI.length; i++) await prisma.threatIntel.create({ data: { title: TI[i], source: pick(["Industry ISAC (synthetic)", "Vendor feed (synthetic)", "Government CERT (synthetic)"]), severity: pick(["HIGH", "MEDIUM", "CRITICAL"]), actor: chance(0.5) ? `Actor-${int(1, 9)}` : null, techniques: [pick(["T1566", "T1078", "T1190", "T1486", "T1552"]), pick(["T1059", "T1021", "T1567"])], relevant: true, publishedAt: daysAgo(int(1, 60)), summary: "Synthetic threat intelligence item." } });
  const TECH: [string, string, string][] = [["T1566", "Phishing", "Initial Access"], ["T1190", "Exploit Public-Facing Application", "Initial Access"], ["T1078", "Valid Accounts", "Defense Evasion"], ["T1059", "Command and Scripting Interpreter", "Execution"], ["T1021", "Remote Services", "Lateral Movement"], ["T1486", "Data Encrypted for Impact", "Impact"], ["T1567", "Exfiltration Over Web Service", "Exfiltration"], ["T1552", "Unsecured Credentials", "Credential Access"], ["T1098", "Account Manipulation", "Persistence"], ["T1530", "Data from Cloud Storage", "Collection"], ["T1562", "Impair Defenses", "Defense Evasion"], ["T1110", "Brute Force", "Credential Access"]];
  for (const [t, n, tac] of TECH) await prisma.detectionCoverage.create({ data: { technique: t, name: n, tactic: tac, status: pick(["COVERED", "COVERED", "PARTIAL", "NOT_COVERED"]), ruleCount: int(0, 12), dataSource: pick(["Splunk", "Falcon", "GuardDuty", "Entra ID"]) } });
  for (let i = 1; i <= 14; i++) await prisma.securityTest.create({ data: { code: `TST-${pad(i)}`, name: `${pick(["Annual pentest", "Mobile app pentest", "API security test", "Red team exercise", "Cloud config review"])} ${2026 - (i % 2)}`, testType: pick(["PENTEST", "RED_TEAM", "VAPT", "API_TEST", "CONFIG_REVIEW"]), target: pick(["Mobile Banking App", "Internet Banking Portal", "Open Finance API", "AWS estate", "Corporate network"]), performedAt: daysAgo(int(10, 400)), provider: pick(["Pentest Firm F", "Internal Assurance"]), status: pick(["REPORTED", "RETEST_PENDING", "CLOSED", "PLANNED"]), findingsCount: int(2, 30), criticalCount: int(0, 3) } });

  // ── Integrations (read-only adapters; all MOCK in demo) ──
  const INTEG = [["jira", "Jira", "Ticketing"], ["confluence", "Confluence", "Knowledge"], ["sharepoint", "SharePoint", "Knowledge"], ["github", "GitHub", "Code"], ["aws", "AWS (Organizations, Security Hub, GuardDuty)", "Cloud"], ["splunk", "Splunk", "SIEM"], ["crowdstrike", "CrowdStrike Falcon", "EDR"], ["tenable", "Tenable", "Vulnerability"], ["entra", "Microsoft Entra ID", "Identity"], ["traceable", "Traceable AI", "API security"]];
  for (const [key, name, category] of INTEG) await prisma.integration.create({ data: { key, name, category, status: "MOCK", lastSyncAt: daysAgo(int(0, 2)), recordsSynced: int(50, 5000), dataQuality: int(70, 99), message: "Mock adapter: returns synthetic data. Configure credentials to enable live read-only sync." } });

  await prisma.workflowConfig.create({ data: { key: "RISK_ACCEPTANCE", name: "Risk acceptance", stages: ["SUBMITTED", "SECURITY_REVIEW", "RISK_REVIEW", "BUSINESS_APPROVAL", "APPROVED", "REJECTED", "PERIODIC_REVIEW", "EXPIRED", "CLOSED"], rules: { maxDurationDays: 365, requireCompensatingControls: true, independentApproval: true } } });
  await prisma.workflowConfig.create({ data: { key: "REPORT_APPROVAL", name: "AI report approval", stages: ["DRAFT", "IN_REVIEW", "APPROVED"], rules: { approverPermission: "report:approve" } } });
  await prisma.workflowConfig.create({ data: { key: "AGENT_RECOMMENDATION", name: "Agent recommendation to task", stages: ["PENDING", "APPROVED", "REJECTED"], rules: { humanApprovalRequired: true } } });
  for (const [k, v] of Object.entries({
    riskMatrix: { bands: { CRITICAL: 20, HIGH: 12, MEDIUM: 6, LOW: 1 }, size: 5 },
    retention: { conversationsDays: 30, auditLogDays: 2555, agentTracesDays: 180 },
    ai: { provider: process.env.AI_PROVIDER ?? "mock", defaultPromptVariant: "C", maxToolCallsPerTurn: 8 },
    demo: { synthetic: true, asOf: NOW.toISOString() },
  })) await prisma.systemSetting.create({ data: { key: k, value: v } });

  // ── Agents ──
  for (let i = 0; i < AGENTS.length; i++) {
    const a = AGENTS[i];
    await prisma.aiAgent.create({ data: { key: a.key, ordinal: i + 1, name: a.name, role: a.role, responsibilities: a.responsibilities, systemPrompt: buildSystemPrompt("C", a), knowledgeSources: a.knowledgeSources, dataSources: a.dataSources, tools: a.tools, permissions: DEFAULT_PERMISSIONS, graded: !!a.graded } });
  }

  // ── Notifications ──
  const ciso = U("ciso@demo.bank");
  for (const [t, b, l, s] of [["3 risk acceptances expired", "RA-008, RA-009, RA-010 passed their expiry date.", "/governance/risk-acceptance", "WARN"], ["Critical SLA breaches", "Critical vulnerabilities past the 5-business-day SLA need attention.", "/operations/vulnerabilities", "CRITICAL"], ["Vendor assessments overdue", "9 vendor assessments are overdue.", "/governance/third-party", "WARN"]] as const)
    await prisma.notification.create({ data: { userId: ciso, title: t, body: b, link: l, severity: s } });

  console.log("Computing 12 months of metric history…");
  await seedMetrics(prisma, dept);
  console.log("Seed complete.");
}

/** Historical monthly snapshots. The current month is computed from live rows; earlier months back-cast a trend from it. */
async function seedMetrics(db: PrismaClient, dept: Record<string, string>) {
  const { computeKpis } = await import("../src/server/metrics");
  const live = await computeKpis(db, NOW);
  const rows: any[] = [];
  for (let m = 11; m >= 0; m--) {
    const period = new Date(Date.UTC(NOW.getUTCFullYear(), NOW.getUTCMonth() - m, 1));
    for (const k of live) {
      const drift = k.betterWhen === "lower" ? 1 + m * 0.035 : 1 - m * 0.025;
      const noise = 1 + (rnd() - 0.5) * 0.04;
      const v = m === 0 ? k.value : Math.max(0, k.value * drift * noise);
      // Count KPIs stay whole numbers in history; ratios keep two decimals.
      rows.push({ metric: k.key, period, value: Number.isInteger(k.value) ? Math.round(v) : Math.round(v * 100) / 100, departmentId: null });
    }
    // Per-team SLA compliance history for the vulnerability dashboard.
    for (const t of ["ITINFRA", "CLOUD", "DIGITAL", "CORE", "EUC"]) rows.push({ metric: "vuln_sla_pct", period, value: Math.round((t === "DIGITAL" || t === "CORE" ? 48 : 78) + m * 0.4 + (rnd() - 0.5) * 8), departmentId: dept[t] });
    rows.push({ metric: "phishing_click_rate", period, value: Math.round((9 - (11 - m) * 0.35 + (rnd() - 0.5)) * 10) / 10, departmentId: null });
    rows.push({ metric: "training_completion", period, value: Math.round(70 + (11 - m) * 2 + rnd() * 3), departmentId: null });
  }
  await db.metricSnapshot.createMany({ data: rows });
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
