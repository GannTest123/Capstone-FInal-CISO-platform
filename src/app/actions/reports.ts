"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/server/db";
import { requireUser, audit } from "@/server/guard";
import { generateReport, REPORT_TYPES } from "@/server/reports";

export async function createReport(_p: unknown, form: FormData) {
  const user = await requireUser("report:write");
  const type = z.string().max(40).parse(form.get("type"));
  if (!REPORT_TYPES[type]) return { error: "Unknown report type" };
  const content = await generateReport(prisma, type);
  const n = await prisma.report.count();
  const code = `RPT-${String(n + 1).padStart(3, "0")}`;
  const r = await prisma.report.create({ data: { code, reportType: type, title: `${REPORT_TYPES[type]} · ${new Date().toISOString().slice(0, 7)}`, status: "DRAFT", content: content as object, createdById: user.id } });
  await audit(user.id, "report.create", "Report", r.id, { code, type });
  redirect(`/intelligence/reports/${code}`);
}

export async function editSection(_p: unknown, form: FormData) {
  const user = await requireUser("report:write");
  const S = z.object({ code: z.string().max(20), index: z.coerce.number().int().min(0).max(50), body: z.string().max(8000) });
  const p = S.parse(Object.fromEntries(form));
  const r = await prisma.report.findUniqueOrThrow({ where: { code: p.code } });
  if (r.status === "APPROVED") return { error: "Approved reports are locked; generate a new version" };
  const c = r.content as { sections: { title: string; body: string }[] };
  if (!c.sections[p.index]) return { error: "No such section" };
  c.sections[p.index].body = p.body;
  await prisma.report.update({ where: { id: r.id }, data: { content: c as object, status: "DRAFT" } });
  await audit(user.id, "report.edit", "Report", r.id, { section: c.sections[p.index].title });
  revalidatePath(`/intelligence/reports/${p.code}`);
  return { ok: true, message: "Section updated (status reset to draft)" };
}

export async function reportTransition(_p: unknown, form: FormData) {
  const user = await requireUser("report:read");
  const S = z.object({ code: z.string().max(20), to: z.enum(["IN_REVIEW", "APPROVED", "DRAFT"]) });
  const p = S.parse(Object.fromEntries(form));
  const r = await prisma.report.findUniqueOrThrow({ where: { code: p.code } });
  if (p.to === "IN_REVIEW") { if (!user.permissions.includes("report:write")) return { error: "Requires report:write" }; }
  if (p.to === "APPROVED") {
    if (!user.permissions.includes("report:approve")) return { error: "Requires report:approve" };
    if (r.createdById === user.id) return { error: "Separation of duties: the author cannot approve their own report" };
    if (r.status !== "IN_REVIEW") return { error: "Submit the report for review first" };
  }
  if (p.to === "DRAFT" && !user.permissions.includes("report:approve") && r.createdById !== user.id) return { error: "Only the author or an approver can return a report to draft" };
  await prisma.report.update({ where: { id: r.id }, data: { status: p.to, ...(p.to === "APPROVED" ? { approvedById: user.id, approvedAt: new Date() } : { approvedById: null, approvedAt: null }) } });
  await prisma.approvalStep.create({ data: { entityType: "REPORT", entityId: r.id, stage: r.status, approverId: user.id, decision: p.to === "DRAFT" ? "RETURN" : "APPROVE" } });
  await audit(user.id, "report.status", "Report", r.id, { from: r.status, to: p.to });
  revalidatePath(`/intelligence/reports/${p.code}`);
  return { ok: true, message: `Status: ${p.to}` };
}
