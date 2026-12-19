"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/server/db";
import { requireUser, audit } from "@/server/guard";
import { scoreRisk } from "@/lib/riskmath";
import { ACCEPTANCE_FLOW, canTransitionAcceptance } from "@/lib/rbac";

const errs = (e: z.ZodError) => ({ error: e.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; ") });
const int15 = z.coerce.number().int().min(1).max(5);

const RiskInput = z.object({
  code: z.string().max(20).optional(), title: z.string().min(5).max(200), description: z.string().min(5).max(4000), category: z.string().min(2).max(60),
  inherentLikelihood: int15, inherentImpact: int15, existingControls: z.string().min(2).max(2000),
  controlEffectiveness: z.enum(["EFFECTIVE", "PARTIALLY_EFFECTIVE", "INEFFECTIVE"]), targetScore: z.coerce.number().int().min(1).max(25),
  appetite: z.enum(["LOW", "MODERATE", "HIGH"]), treatment: z.enum(["MITIGATE", "ACCEPT", "TRANSFER", "AVOID"]), status: z.enum(["OPEN", "MONITORING", "CLOSED"]),
  ownerEmail: z.email(), departmentCode: z.string().max(20), serviceCode: z.string().max(40).optional(), reviewDate: z.coerce.date(), note: z.string().max(500).optional(),
});

/** Create or update a risk. Residual values come from scoreRisk(); every change writes RiskHistory. */
export async function saveRisk(_p: unknown, form: FormData) {
  const user = await requireUser("risk:write");
  const p = RiskInput.safeParse(Object.fromEntries([...form.entries()].filter(([, v]) => v !== "")));
  if (!p.success) return errs(p.error);
  const d = p.data;
  const [owner, dept, svc] = await Promise.all([
    prisma.user.findUnique({ where: { email: d.ownerEmail } }), prisma.department.findUnique({ where: { code: d.departmentCode } }),
    d.serviceCode ? prisma.businessService.findUnique({ where: { code: d.serviceCode } }) : null,
  ]);
  if (!owner || !dept) return { error: "Unknown owner or department" };
  if (!user.permissions.includes("scope:all") && dept.id !== user.departmentId) return { error: "You can only manage risks in your own department" };
  const s = scoreRisk({ likelihood: d.inherentLikelihood, impact: d.inherentImpact, controlEffectiveness: d.controlEffectiveness });
  const data = {
    title: d.title, description: d.description, category: d.category, inherentLikelihood: d.inherentLikelihood, inherentImpact: d.inherentImpact, inherentScore: s.inherentScore,
    existingControls: d.existingControls, controlEffectiveness: d.controlEffectiveness, residualLikelihood: s.residualLikelihood, residualImpact: s.residualImpact, residualScore: s.residualScore,
    targetScore: d.targetScore, appetite: d.appetite, treatment: d.treatment, status: d.status, ownerId: owner.id, departmentId: dept.id, businessServiceId: svc?.id ?? null, reviewDate: d.reviewDate,
  };
  let code = d.code;
  if (code) {
    const before = await prisma.risk.findUniqueOrThrow({ where: { code } });
    await prisma.risk.update({ where: { code }, data: { ...data, history: { create: { residualScore: s.residualScore, changedBy: user.name, note: d.note ?? "Updated" } } } });
    await audit(user.id, "risk.update", "Risk", before.id, { code, residual: [before.residualScore, s.residualScore] });
  } else {
    const n = await prisma.risk.count();
    code = `RSK-${String(n + 1).padStart(3, "0")}`;
    const r = await prisma.risk.create({ data: { code, ...data, history: { create: { residualScore: s.residualScore, changedBy: user.name, note: d.note ?? "Created" } } } });
    await audit(user.id, "risk.create", "Risk", r.id, { code });
  }
  revalidatePath("/governance/risk-register");
  redirect(`/governance/risk-register/${code}`);
}

const AccInput = z.object({
  riskCode: z.string().max(20), businessOwnerEmail: z.email(), justification: z.string().min(20).max(4000),
  compensatingControls: z.string().min(10).max(4000), expiresAt: z.coerce.date(),
});

export async function submitAcceptance(_p: unknown, form: FormData) {
  const user = await requireUser("acceptance:submit");
  const p = AccInput.safeParse(Object.fromEntries(form));
  if (!p.success) return errs(p.error);
  const d = p.data;
  const maxDays = 365;
  if (d.expiresAt <= new Date() || d.expiresAt.getTime() - Date.now() > maxDays * 86400000) return { error: "Expiry must be in the future and within 12 months" };
  const [risk, owner] = await Promise.all([prisma.risk.findUnique({ where: { code: d.riskCode } }), prisma.user.findUnique({ where: { email: d.businessOwnerEmail }, include: { role: true } })]);
  if (!risk || !owner) return { error: "Unknown risk or business owner" };
  if (!owner.role.permissions.includes("acceptance:business_approve")) return { error: "The named business owner's role cannot give business approval" };
  if (owner.id === user.id) return { error: "Separation of duties: you cannot name yourself as the business approver" };
  const n = await prisma.riskAcceptance.count();
  const code = `RA-${String(n + 1).padStart(3, "0")}`;
  const acc = await prisma.riskAcceptance.create({ data: { code, riskId: risk.id, requesterId: user.id, businessOwnerId: owner.id, justification: d.justification, compensatingControls: d.compensatingControls, expiresAt: d.expiresAt, status: "SUBMITTED" } });
  await audit(user.id, "acceptance.submit", "RiskAcceptance", acc.id, { code, risk: risk.code });
  redirect(`/governance/risk-acceptance/${code}`);
}

export async function decideAcceptance(_p: unknown, form: FormData) {
  const user = await requireUser("acceptance:read");
  const S = z.object({ code: z.string().max(20), decision: z.enum(["APPROVE", "REJECT"]), comment: z.string().max(2000).optional() });
  const p = S.safeParse(Object.fromEntries(form));
  if (!p.success) return errs(p.error);
  const acc = await prisma.riskAcceptance.findUniqueOrThrow({ where: { code: p.data.code } });
  const check = canTransitionAcceptance(user, acc, p.data.decision);
  if (!check.ok) {
    await audit(user.id, "acceptance.denied", "RiskAcceptance", acc.id, { reason: check.reason });
    return { error: check.reason };
  }
  if (p.data.decision === "REJECT" && !p.data.comment) return { error: "A rejection needs a comment" };
  const next = p.data.decision === "APPROVE" ? ACCEPTANCE_FLOW[acc.status].next : "REJECTED";
  await prisma.$transaction([
    prisma.approvalStep.create({ data: { entityType: "RISK_ACCEPTANCE", entityId: acc.id, stage: acc.status, approverId: user.id, decision: p.data.decision, comment: p.data.comment ?? null } }),
    prisma.riskAcceptance.update({ where: { id: acc.id }, data: { status: next } }),
  ]);
  if (next === "APPROVED" && acc.riskId) await prisma.risk.update({ where: { id: acc.riskId }, data: { treatment: "ACCEPT" } });
  await audit(user.id, "acceptance.decide", "RiskAcceptance", acc.id, { from: acc.status, to: next, decision: p.data.decision });
  revalidatePath(`/governance/risk-acceptance/${acc.code}`);
  return { ok: true, message: `${acc.code}: ${acc.status} → ${next}` };
}

/** Marks approved acceptances past their expiry date as EXPIRED (also run by the background job). */
export async function expireAcceptances() {
  const user = await requireUser("acceptance:risk_review");
  const r = await prisma.riskAcceptance.updateMany({ where: { status: { in: ["APPROVED", "PERIODIC_REVIEW"] }, expiresAt: { lt: new Date() } }, data: { status: "EXPIRED" } });
  await audit(user.id, "acceptance.expire_sweep", "RiskAcceptance", null, { expired: r.count });
  revalidatePath("/governance/risk-acceptance");
}

export async function updateAuditFinding(_p: unknown, form: FormData) {
  const user = await requireUser("audit:write");
  const S = z.object({ code: z.string().max(20), status: z.enum(["OPEN", "IN_PROGRESS", "PENDING_VALIDATION", "CLOSED"]) });
  const p = S.safeParse(Object.fromEntries(form));
  if (!p.success) return errs(p.error);
  const f = await prisma.auditFinding.update({ where: { code: p.data.code }, data: { status: p.data.status } });
  await audit(user.id, "audit_finding.status", "AuditFinding", f.id, { status: p.data.status });
  revalidatePath("/governance/audit");
  return { ok: true, message: `${f.code} → ${p.data.status}` };
}

export async function reviewPolicy(_p: unknown, form: FormData) {
  const user = await requireUser("policy:write");
  const S = z.object({ code: z.string().max(20), status: z.enum(["APPROVED", "DRAFT", "UNDER_REVIEW"]), nextReviewAt: z.coerce.date() });
  const p = S.safeParse(Object.fromEntries(form));
  if (!p.success) return errs(p.error);
  const pol = await prisma.policy.update({ where: { code: p.data.code }, data: { status: p.data.status, nextReviewAt: p.data.nextReviewAt, ...(p.data.status === "APPROVED" ? { approvedAt: new Date() } : {}) } });
  await audit(user.id, "policy.review", "Policy", pol.id, p.data);
  revalidatePath("/governance/policies");
  return { ok: true, message: `${pol.code} updated` };
}

export async function recordVendorAssessment(_p: unknown, form: FormData) {
  const user = await requireUser("vendor:write");
  const S = z.object({ code: z.string().max(20), nextDue: z.coerce.date() });
  const p = S.safeParse(Object.fromEntries(form));
  if (!p.success) return errs(p.error);
  const v = await prisma.vendor.update({ where: { code: p.data.code }, data: { assessmentStatus: "CURRENT", lastAssessedAt: new Date(), nextAssessmentDue: p.data.nextDue } });
  await audit(user.id, "vendor.assessed", "Vendor", v.id, { nextDue: p.data.nextDue });
  revalidatePath("/governance/third-party");
  return { ok: true, message: `${v.name} assessment recorded` };
}

export async function updateObligation(_p: unknown, form: FormData) {
  const user = await requireUser("compliance:write");
  const S = z.object({ code: z.string().max(20), status: z.enum(["COMPLIANT", "PARTIAL", "NON_COMPLIANT", "NOT_ASSESSED"]), evidenceStatus: z.enum(["AVAILABLE", "MISSING", "EXPIRED"]) });
  const p = S.safeParse(Object.fromEntries(form));
  if (!p.success) return errs(p.error);
  if (p.data.status === "COMPLIANT" && p.data.evidenceStatus !== "AVAILABLE") return { error: "An obligation cannot be marked compliant without available evidence" };
  const o = await prisma.regulatoryObligation.update({ where: { code: p.data.code }, data: { status: p.data.status, evidenceStatus: p.data.evidenceStatus, lastAssessedAt: new Date() } });
  await audit(user.id, "obligation.assess", "RegulatoryObligation", o.id, p.data);
  revalidatePath("/governance/compliance");
  return { ok: true, message: `${o.code} assessed` };
}

