import type { Permission } from "./rbac";

export interface NavItem { title: string; href: string; icon: string; perm: Permission; description: string }
export interface NavGroup { title: string; items: NavItem[] }

// Navigation in the order the CISO asked for. Each page enforces `perm` on the server.
// AI Risk Assessment is the risk register filtered to the AI category.
export const NAV: NavGroup[] = [
  { title: "Executive", items: [
    { title: "Executive Overview", href: "/executive/overview", icon: "LayoutDashboard", perm: "dashboard:read", description: "KPIs, charts and AI briefing" },
    { title: "AI Deputy CISO", href: "/executive/deputy-ciso", icon: "BrainCircuit", perm: "agent:use", description: "Coordinated multi-agent reviews" },
    { title: "Security Posture", href: "/executive/maturity", icon: "Radar", perm: "dashboard:read", description: "Maturity and posture by domain and department" },
    { title: "Enterprise Risk Management", href: "/executive/enterprise-risk", icon: "Gauge", perm: "risk:read", description: "Heatmap and top risks" },
    { title: "Board Reporting", href: "/executive/board", icon: "Presentation", perm: "board:read", description: "Board-level summary" },
  ]},
  { title: "Security Operations", items: [
    { title: "SOC Operations", href: "/operations/soc", icon: "MonitorDot", perm: "soc:read", description: "Operations at a glance" },
    { title: "Incident Management", href: "/operations/incidents", icon: "Siren", perm: "incident:read", description: "Incidents and BSP reportability" },
    { title: "Threat Intelligence", href: "/operations/threat-intel", icon: "Crosshair", perm: "threat:read", description: "Relevant threat reports" },
    { title: "Vulnerability Management", href: "/operations/vulnerabilities", icon: "Bug", perm: "vuln:read", description: "Risk-based prioritisation and SLA" },
    { title: "Detection Coverage", href: "/operations/detection", icon: "ScanSearch", perm: "detection:read", description: "MITRE ATT&CK coverage" },
  ]},
  { title: "Security Engineering", items: [
    { title: "Infrastructure Security", href: "/engineering/infrastructure", icon: "Server", perm: "engineering:read", description: "Servers and infrastructure" },
    { title: "Cloud Security", href: "/engineering/cloud", icon: "Cloud", perm: "engineering:read", description: "AWS accounts" },
    { title: "Application Security", href: "/engineering/application", icon: "AppWindow", perm: "engineering:read", description: "Business applications" },
    { title: "Network Security", href: "/engineering/network", icon: "Network", perm: "engineering:read", description: "Network controls" },
    { title: "Endpoint Security", href: "/engineering/endpoint", icon: "Laptop", perm: "engineering:read", description: "Endpoint fleet" },
    { title: "Identity and Access Management", href: "/engineering/iam", icon: "KeyRound", perm: "engineering:read", description: "Identity protection coverage" },
    { title: "Offensive Security Assessments", href: "/operations/testing", icon: "FlaskConical", perm: "testing:read", description: "Pentests, VAPT and retests" },
    { title: "API Security", href: "/engineering/api", icon: "Webhook", perm: "engineering:read", description: "API inventory and coverage" },
    { title: "Security Architecture", href: "/engineering/architecture", icon: "Workflow", perm: "architecture:read", description: "Interactive architecture repository" },
  ]},
  { title: "Governance", items: [
    { title: "Governance, Risk and Compliance", href: "/governance/risk-register", icon: "ListChecks", perm: "risk:read", description: "Enterprise risk register" },
    { title: "Regulatory Compliance", href: "/governance/compliance", icon: "Scale", perm: "compliance:read", description: "Obligations, frameworks and controls" },
    { title: "Data Privacy", href: "/governance/privacy", icon: "ShieldCheck", perm: "privacy:read", description: "Processing activities and PIAs" },
    { title: "Third-Party Risk", href: "/governance/third-party", icon: "Handshake", perm: "vendor:read", description: "Vendors and assessments" },
    { title: "Audit Management", href: "/governance/audit", icon: "ClipboardCheck", perm: "audit:read", description: "Audit findings" },
    { title: "Policy Management", href: "/governance/policies", icon: "FileText", perm: "policy:read", description: "Policies and reviews" },
    { title: "Risk Acceptance", href: "/governance/risk-acceptance", icon: "Stamp", perm: "acceptance:read", description: "Acceptance workflow with SoD" },
    { title: "Business Continuity", href: "/governance/continuity", icon: "LifeBuoy", perm: "compliance:read", description: "BCP plans and recovery tests" },
  ]},
  { title: "AI Security", items: [
    { title: "AI Governance and Inventory", href: "/engineering/ai-security", icon: "Bot", perm: "engineering:read", description: "AI workloads and use-case governance" },
    { title: "AI Agent Security", href: "/intelligence/agents", icon: "Sparkles", perm: "agent:use", description: "Agents, guardrails, executions and findings" },
    { title: "AI Risk Assessment", href: "/governance/risk-register?category=AI", icon: "BrainCircuit", perm: "risk:read", description: "AI risks in the risk register" },
  ]},
  { title: "Strategy", items: [
    { title: "Security Control Coverage", href: "/management/coverage-matrix", icon: "Grid3x3", perm: "coverage:read", description: "Assets × capabilities" },
    { title: "Security Tools and Investments", href: "/management/tools", icon: "Wrench", perm: "tool:read", description: "Products, licences and recommendations" },
    { title: "Security Investments", href: "/management/investments", icon: "TrendingUp", perm: "investment:read", description: "ALE, ROSI and proposals" },
    { title: "Budget and ROSI", href: "/management/budget", icon: "Wallet", perm: "budget:read", description: "Plan vs actual (PHP)" },
    { title: "Security Roadmap", href: "/management/roadmap", icon: "Map", perm: "roadmap:read", description: "Three-year roadmap" },
    { title: "Gap Assessment", href: "/management/gap-analysis", icon: "SearchCheck", perm: "gap:read", description: "Findings by business service" },
    { title: "Team Performance", href: "/management/team", icon: "Users", perm: "team:read", description: "Remediation by team" },
  ]},
  { title: "Intelligence", items: [
    { title: "Knowledge Base", href: "/intelligence/knowledge-base", icon: "Library", perm: "kb:read", description: "Documents and search" },
    { title: "Reports", href: "/intelligence/reports", icon: "FileBarChart", perm: "report:read", description: "Generate, approve, export" },
    { title: "Integrations", href: "/intelligence/integrations", icon: "Plug", perm: "integration:read", description: "Read-only adapters" },
    { title: "Activity Logs", href: "/intelligence/activity-logs", icon: "History", perm: "logs:read", description: "Audit trail" },
  ]},
  { title: "Administration", items: [
    { title: "User Management", href: "/admin/users", icon: "UserCog", perm: "admin:read", description: "Users and status" },
    { title: "Roles and Permissions", href: "/admin/roles", icon: "LockKeyhole", perm: "admin:read", description: "Configurable roles" },
    { title: "Workflow Configuration", href: "/admin/workflows", icon: "GitBranch", perm: "admin:read", description: "Approval workflows" },
    { title: "SLA Configuration", href: "/admin/sla", icon: "Timer", perm: "admin:read", description: "Remediation SLA policies" },
    { title: "System Settings", href: "/admin/settings", icon: "Settings", perm: "admin:read", description: "Platform settings" },
  ]},
];

export const NAV_FLAT = NAV.flatMap((g) => g.items.map((i) => ({ ...i, group: g.title })));
export const findNav = (href: string) => NAV_FLAT.find((n) => !n.href.includes("?") && (href === n.href || href.startsWith(n.href + "/")));
