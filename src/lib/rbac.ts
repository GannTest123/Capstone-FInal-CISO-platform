// Role and permission catalogue. Roles are stored in the database (configurable
// in Administration → Roles and Permissions); this file holds the seed defaults
// and the pure permission-check helpers used on the server.

export const PERMISSIONS = [
  "dashboard:read", "board:read", "board:write", "board:approve",
  "risk:read", "risk:write",
  "finding:read", "finding:write",
  "vuln:read", "vuln:write",
  "incident:read", "incident:write",
  "soc:read", "threat:read", "detection:read", "testing:read", "testing:write",
  "engineering:read", "architecture:read", "architecture:write",
  "compliance:read", "compliance:write",
  "audit:read", "audit:write",
  "policy:read", "policy:write",
  "privacy:read", "privacy:write",
  "vendor:read", "vendor:write",
  "acceptance:read", "acceptance:submit", "acceptance:security_review", "acceptance:risk_review", "acceptance:business_approve",
  "tool:read", "tool:write", "coverage:read", "coverage:write", "gap:read",
  "investment:read", "investment:write", "budget:read", "budget:write", "roadmap:read", "roadmap:write", "team:read",
  "agent:use", "agent:configure", "kb:read", "kb:upload",
  "kb:class:PUBLIC", "kb:class:INTERNAL", "kb:class:CONFIDENTIAL", "kb:class:RESTRICTED",
  "report:read", "report:write", "report:approve",
  "integration:read", "logs:read",
  "admin:read", "admin:write",
  "scope:all", // without this, record-level filters restrict data to the user's own department
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const READ_ALL: Permission[] = PERMISSIONS.filter((p) => p.endsWith(":read")) as Permission[];
const KB_ALL: Permission[] = ["kb:class:PUBLIC", "kb:class:INTERNAL", "kb:class:CONFIDENTIAL", "kb:class:RESTRICTED"];
const KB_STD: Permission[] = ["kb:class:PUBLIC", "kb:class:INTERNAL"];

export interface RoleDef { key: string; name: string; description: string; readOnly?: boolean; permissions: Permission[] }

export const ROLE_DEFS: RoleDef[] = [
  { key: "CISO", name: "CISO", description: "Accountable executive for cybersecurity", permissions: [...READ_ALL, "risk:write", "finding:write", "board:write", "board:approve", "report:write", "report:approve", "investment:write", "budget:write", "roadmap:write", "agent:use", "agent:configure", "kb:upload", "acceptance:submit", "acceptance:security_review", "tool:write", "coverage:write", "architecture:write", ...KB_ALL, "scope:all"] },
  { key: "DEPUTY_CISO", name: "Deputy CISO", description: "Runs the security programme day to day", permissions: [...READ_ALL, "risk:write", "finding:write", "board:write", "report:write", "investment:write", "roadmap:write", "agent:use", "kb:upload", "acceptance:submit", "acceptance:security_review", "tool:write", "coverage:write", ...KB_ALL, "scope:all"] },
  { key: "SECURITY_DIRECTOR", name: "Security Director", description: "Leads a security function", permissions: [...READ_ALL.filter((p) => !p.startsWith("admin")), "risk:write", "finding:write", "vuln:write", "incident:write", "agent:use", "acceptance:submit", "acceptance:security_review", "tool:write", "coverage:write", ...KB_STD, "kb:class:CONFIDENTIAL", "scope:all"] },
  { key: "SOC_MANAGER", name: "SOC Manager", description: "Manages security operations centre", permissions: ["dashboard:read", "soc:read", "incident:read", "incident:write", "threat:read", "detection:read", "vuln:read", "finding:read", "coverage:read", "tool:read", "agent:use", "kb:read", "report:read", "team:read", ...KB_STD, "kb:class:CONFIDENTIAL"] },
  { key: "SOC_ANALYST", name: "SOC Analyst", description: "Triage and investigation", permissions: ["dashboard:read", "soc:read", "incident:read", "incident:write", "threat:read", "detection:read", "kb:read", ...KB_STD] },
  { key: "INFRA_SEC_ENGINEER", name: "Infrastructure Security Engineer", description: "Infrastructure, cloud and endpoint controls", permissions: ["dashboard:read", "engineering:read", "architecture:read", "vuln:read", "vuln:write", "finding:read", "finding:write", "coverage:read", "coverage:write", "tool:read", "gap:read", "agent:use", "kb:read", "acceptance:submit", "acceptance:read", ...KB_STD] },
  { key: "APPSEC_ENGINEER", name: "Application Security Engineer", description: "Application and API security", permissions: ["dashboard:read", "engineering:read", "architecture:read", "vuln:read", "vuln:write", "finding:read", "finding:write", "testing:read", "coverage:read", "tool:read", "gap:read", "agent:use", "kb:read", "acceptance:submit", "acceptance:read", ...KB_STD] },
  { key: "SECURITY_ARCHITECT", name: "Security Architect", description: "Architecture review and standards", permissions: ["dashboard:read", "engineering:read", "architecture:read", "architecture:write", "finding:read", "finding:write", "coverage:read", "tool:read", "gap:read", "risk:read", "agent:use", "kb:read", ...KB_STD, "kb:class:CONFIDENTIAL", "scope:all"] },
  { key: "GRC_OFFICER", name: "GRC Officer", description: "Risk, compliance and policy", permissions: ["dashboard:read", "risk:read", "risk:write", "compliance:read", "compliance:write", "audit:read", "policy:read", "policy:write", "vendor:read", "vendor:write", "acceptance:read", "acceptance:risk_review", "finding:read", "gap:read", "coverage:read", "agent:use", "kb:read", "kb:upload", "report:read", "report:write", ...KB_STD, "kb:class:CONFIDENTIAL", "scope:all"] },
  { key: "DPO", name: "Data Protection Officer", description: "Data Privacy Act compliance", permissions: ["dashboard:read", "privacy:read", "privacy:write", "compliance:read", "vendor:read", "incident:read", "risk:read", "agent:use", "kb:read", "kb:upload", "report:read", ...KB_ALL, "scope:all"] },
  { key: "VULN_MANAGER", name: "Vulnerability Manager", description: "Vulnerability programme and SLA", permissions: ["dashboard:read", "vuln:read", "vuln:write", "finding:read", "coverage:read", "tool:read", "team:read", "agent:use", "kb:read", "acceptance:read", "acceptance:submit", "admin:read", ...KB_STD, "scope:all"] },
  { key: "ASSURANCE_SPECIALIST", name: "Security Assurance Specialist", description: "Security testing assurance", permissions: ["dashboard:read", "testing:read", "testing:write", "vuln:read", "finding:read", "finding:write", "agent:use", "kb:read", ...KB_STD, "scope:all"] },
  { key: "INTERNAL_AUDITOR", name: "Internal Auditor", description: "Independent read-only assurance", readOnly: true, permissions: [...READ_ALL.filter((p) => !p.startsWith("admin")), ...KB_STD, "kb:class:CONFIDENTIAL", "scope:all"] },
  { key: "BUSINESS_RISK_OWNER", name: "Business Risk Owner", description: "Owns business risk and approves acceptance", permissions: ["dashboard:read", "risk:read", "finding:read", "acceptance:read", "acceptance:business_approve", "report:read", "kb:read", ...KB_STD] },
  { key: "EXECUTIVE_VIEWER", name: "Executive Viewer", description: "Board and executive read access", readOnly: true, permissions: ["dashboard:read", "board:read", "report:read", "risk:read", "budget:read", "roadmap:read", "kb:class:PUBLIC", "scope:all"] },
  { key: "SYSTEM_ADMIN", name: "System Administrator", description: "Platform administration, no security-data approval", permissions: ["dashboard:read", "admin:read", "admin:write", "logs:read", "integration:read", "agent:configure", "kb:class:PUBLIC"] },
];

export interface SessionUser {
  id: string; email: string; name: string; roleKey: string; roleName: string;
  departmentId: string; departmentCode: string; permissions: string[];
}

export function can(user: Pick<SessionUser, "permissions"> | null | undefined, perm: Permission): boolean {
  return !!user && user.permissions.includes(perm);
}

export function allowedClassifications(user: Pick<SessionUser, "permissions">): string[] {
  return ["PUBLIC", "INTERNAL", "CONFIDENTIAL", "RESTRICTED"].filter((c) => user.permissions.includes(`kb:class:${c}`));
}

/** Prisma where-fragment restricting records to the user's department unless they hold scope:all. */
export function departmentScope(user: SessionUser): { departmentId?: string } {
  return user.permissions.includes("scope:all") ? {} : { departmentId: user.departmentId };
}

/** Risk acceptance workflow stages and the permission each transition requires. */
export const ACCEPTANCE_FLOW: Record<string, { next: string; perm: Permission; label: string }> = {
  SUBMITTED: { next: "SECURITY_REVIEW", perm: "acceptance:security_review", label: "Start security review" },
  SECURITY_REVIEW: { next: "RISK_REVIEW", perm: "acceptance:security_review", label: "Pass security review" },
  RISK_REVIEW: { next: "BUSINESS_APPROVAL", perm: "acceptance:risk_review", label: "Pass risk review" },
  BUSINESS_APPROVAL: { next: "APPROVED", perm: "acceptance:business_approve", label: "Approve (business owner)" },
  APPROVED: { next: "PERIODIC_REVIEW", perm: "acceptance:risk_review", label: "Start periodic review" },
  PERIODIC_REVIEW: { next: "CLOSED", perm: "acceptance:risk_review", label: "Close" },
};

/**
 * Separation of duties: nobody approves their own request, and the business
 * approval must come from the named business owner.
 */
export function canTransitionAcceptance(
  user: SessionUser,
  acc: { status: string; requesterId: string; businessOwnerId: string },
  decision: "APPROVE" | "REJECT",
): { ok: boolean; reason?: string } {
  const step = ACCEPTANCE_FLOW[acc.status];
  if (!step) return { ok: false, reason: `No transition from ${acc.status}` };
  if (acc.requesterId === user.id) return { ok: false, reason: "Separation of duties: you cannot review or approve your own risk acceptance request" };
  if (!can(user, step.perm)) return { ok: false, reason: `Requires permission ${step.perm}` };
  if (acc.status === "BUSINESS_APPROVAL" && acc.businessOwnerId !== user.id)
    return { ok: false, reason: "Only the named business owner can give business approval" };
  if (decision === "REJECT" && ["APPROVED", "PERIODIC_REVIEW"].includes(acc.status))
    return { ok: true };
  return { ok: true };
}
