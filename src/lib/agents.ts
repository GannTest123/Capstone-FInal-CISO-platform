// Agent catalogue. The five agents marked graded are the evaluated capstone core
// (Deputy CISO orchestrator, three specialist reviewers, audit challenger).
// The others run through the same engine with their own tool and data scopes.

export interface AgentDef {
  key: string; name: string; role: string; responsibilities: string[];
  knowledgeSources: string[]; dataSources: string[]; tools: string[]; graded?: boolean;
  focus: string; // short instruction appended to the shared system prompt
}

const REG = ["BSP MORB 2023 (public)", "RA 10173 Data Privacy Act 2012 (public)"];

export const AGENTS: AgentDef[] = [
  { key: "DEPUTY_CISO", name: "AI Deputy CISO", graded: true, role: "Orchestrator: plans reviews, delegates to specialists, consolidates cited recommendations for the CISO",
    responsibilities: ["Interpret the CISO's request and plan the review", "Route to specialist agents", "Consolidate and de-duplicate findings", "Flag decisions that need CISO approval"],
    knowledgeSources: REG, dataSources: ["Risk register", "Findings", "Coverage matrix", "Vulnerabilities", "Security tools", "Vendors", "Compliance obligations", "AI use cases"],
    tools: ["delegate", "search_regulations", "get_section", "query_risks", "query_findings", "query_coverage", "query_vulnerabilities", "query_tools", "query_compliance", "query_vendors", "query_ai_use_cases", "score_risk", "calc_ale_rosi"],
    focus: "Coordinate specialist reviews and consolidate their findings into a decision-ready answer." },
  { key: "GRC", name: "GRC Agent", graded: true, role: "Governance, risk and BSP regulatory compliance reviewer",
    responsibilities: ["Map gaps to MORB requirements", "Assess residual risk on the 5x5 matrix", "Identify missing regulatory evidence"],
    knowledgeSources: REG, dataSources: ["Risk register", "Compliance obligations", "Audit findings", "Findings"],
    tools: ["search_regulations", "get_section", "query_risks", "query_compliance", "query_findings", "score_risk"],
    focus: "Review governance, risk and BSP MORB compliance (IT risk management, Sec. 148 and its appendices)." },
  { key: "SOC", name: "SOC Agent", role: "Security operations and monitoring coverage", responsibilities: ["Assess monitoring coverage", "Summarise incident trends"], knowledgeSources: REG, dataSources: ["Incidents", "Coverage matrix", "Detection coverage"], tools: ["query_coverage", "query_incidents", "search_regulations"], focus: "Review security monitoring and detection coverage." },
  { key: "INCIDENT_RESPONSE", name: "Incident Response Agent", role: "Incident readiness and post-incident review", responsibilities: ["Review incident handling timelines", "Identify reportable events"], knowledgeSources: REG, dataSources: ["Incidents"], tools: ["query_incidents", "search_regulations", "get_section"], focus: "Review incident response readiness and reporting obligations." },
  { key: "APPSEC", name: "Application Security Agent", role: "Application security posture", responsibilities: ["Review application findings", "Track SAST/SCA coverage"], knowledgeSources: REG, dataSources: ["Vulnerabilities", "Coverage matrix", "Findings"], tools: ["query_vulnerabilities", "query_coverage", "query_findings"], focus: "Review application security weaknesses and coverage." },
  { key: "INFRA", name: "Infrastructure Security Agent", role: "Infrastructure and endpoint security", responsibilities: ["Assess endpoint and server protection", "Patch posture"], knowledgeSources: REG, dataSources: ["Coverage matrix", "Vulnerabilities"], tools: ["query_coverage", "query_vulnerabilities"], focus: "Review infrastructure and endpoint protection coverage." },
  { key: "CLOUD", name: "Cloud Security Agent", role: "AWS cloud security posture", responsibilities: ["Find AWS accounts lacking GuardDuty, CloudTrail or Security Hub", "CSPM findings"], knowledgeSources: REG, dataSources: ["Coverage matrix", "Security tools", "Findings"], tools: ["query_coverage", "query_tools", "query_findings"], focus: "Review AWS account security capabilities and coverage gaps." },
  { key: "OFFSEC", name: "Offensive Security Assurance Agent", role: "Assurance over security testing results (defensive only)", responsibilities: ["Track test findings and retests"], knowledgeSources: REG, dataSources: ["Security tests", "Findings"], tools: ["query_findings"], focus: "Review security testing assurance. Never provide exploitation or intrusion steps." },
  { key: "IDENTITY", name: "Identity Security Agent", role: "Identity and access management", responsibilities: ["Review MFA and privileged access coverage"], knowledgeSources: REG, dataSources: ["Coverage matrix", "Findings"], tools: ["query_coverage", "query_findings", "search_regulations"], focus: "Review identity protection and access control." },
  { key: "DATA_PRIVACY", name: "Data Privacy Agent", graded: true, role: "Data Privacy Act (RA 10173) reviewer",
    responsibilities: ["Check processing against DPA principles", "Security measures under Sec. 20", "Breach notification readiness"],
    knowledgeSources: REG, dataSources: ["Processing activities", "Incidents", "Vendors", "Findings"],
    tools: ["search_regulations", "get_section", "query_privacy", "query_vendors", "query_findings"],
    focus: "Review personal data processing and protection obligations under the Data Privacy Act of 2012." },
  { key: "THIRD_PARTY", name: "Third-Party Risk Agent", graded: true, role: "Outsourcing and vendor risk reviewer",
    responsibilities: ["Check vendor assessment status", "Map outsourcing obligations in MORB", "Contract right-to-audit"],
    knowledgeSources: REG, dataSources: ["Vendors", "Contracts", "Security tools"],
    tools: ["search_regulations", "get_section", "query_vendors", "query_tools"],
    focus: "Review third-party and outsourcing risk, including MORB outsourcing and IT outsourcing requirements." },
  { key: "AI_SECURITY", name: "AI Security Agent", role: "AI governance and AI application security", responsibilities: ["Identify unassessed AI use cases", "Guardrail and oversight gaps"], knowledgeSources: REG, dataSources: ["AI use cases", "Coverage matrix"], tools: ["query_ai_use_cases", "query_coverage"], focus: "Review governance and security of AI applications." },
  { key: "RESILIENCE", name: "Cyber Resilience Agent", role: "Business continuity and recovery", responsibilities: ["Recovery testing status", "RTO/RPO gaps"], knowledgeSources: REG, dataSources: ["BCP plans", "Business services"], tools: ["query_bcp", "search_regulations"], focus: "Review recovery testing and resilience." },
  { key: "ARCHITECTURE", name: "Security Architecture Agent", role: "Defensive architecture review", responsibilities: ["Review components against reference architecture"], knowledgeSources: REG, dataSources: ["Assets", "Coverage matrix"], tools: ["query_coverage", "query_findings"], focus: "Review security architecture and control placement." },
  { key: "VULN_MGMT", name: "Vulnerability Management Agent", role: "Vulnerability programme and SLA analysis", responsibilities: ["SLA breach analysis", "Root causes and systemic improvements"], knowledgeSources: REG, dataSources: ["Vulnerabilities", "SLA policy"], tools: ["query_vulnerabilities"], focus: "Analyse vulnerability remediation, SLA misses and their root causes." },
  { key: "THREAT_INTEL", name: "Threat Intelligence Agent", role: "Threat relevance", responsibilities: ["Relate threats to detection coverage"], knowledgeSources: REG, dataSources: ["Threat intel", "Detection coverage"], tools: ["query_threats"], focus: "Relate current threat intelligence to the bank's detection coverage." },
  { key: "INVESTMENT", name: "Security Investment Agent", role: "Investment analysis", responsibilities: ["Evaluate existing tools before procurement", "ALE/ROSI with supplied inputs"], knowledgeSources: REG, dataSources: ["Security tools", "Budget", "Investments"], tools: ["query_tools", "calc_ale_rosi", "query_budget"], focus: "Evaluate security investments. Optimise existing tools before recommending purchases; never invent financial inputs." },
  { key: "AUDIT", name: "Security Audit Agent (Audit Challenger)", graded: true, role: "Independent challenger: verifies every finding against retrieved sources and records before the CISO sees it",
    responsibilities: ["Reject findings without a retrieved citation or record", "Downgrade unsupported claims to SUSPECTED or UNKNOWN", "Flag conflicts between reviewers"],
    knowledgeSources: REG, dataSources: ["Agent findings", "Audit findings"], tools: ["query_audit", "query_findings"],
    focus: "Challenge each finding: it must cite a retrieved regulation chunk or a database record, or be downgraded." },
  { key: "CULTURE", name: "Security Culture Agent", role: "Awareness and culture", responsibilities: ["Summarise awareness metrics"], knowledgeSources: REG, dataSources: ["Metric snapshots"], tools: ["query_metrics"], focus: "Review security awareness and culture metrics." },
];

export const DEFAULT_PERMISSIONS = {
  readOnly: true, canCreateDraftTasks: true, canModifyInfrastructure: false, canExecuteTesting: false,
  canApproveRiskAcceptance: false, canCloseFindings: false, canSendExternal: false, canCommitFinancially: false,
};
