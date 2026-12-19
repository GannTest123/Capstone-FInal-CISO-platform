"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/server/db";
import { requireUser, audit } from "@/server/guard";

export async function updateFinding(_p: unknown, form: FormData) {
  const user = await requireUser("finding:write");
  const S = z.object({ code: z.string().max(20), status: z.enum(["OPEN", "IN_PROGRESS", "REMEDIATED", "VALIDATED", "CLOSED"]), verification: z.enum(["VERIFIED", "EVIDENCE_GAP"]) });
  const p = S.safeParse(Object.fromEntries(form));
  if (!p.success) return { error: "Invalid input" };
  const f = await prisma.finding.findUniqueOrThrow({ where: { code: p.data.code } });
  if (p.data.status === "CLOSED" && f.status !== "VALIDATED") return { error: "A finding must be validated before it can be closed" };
  await prisma.finding.update({ where: { id: f.id }, data: p.data });
  await audit(user.id, "finding.update", "Finding", f.id, { from: f.status, ...p.data });
  revalidatePath(`/management/gap-analysis/${f.code}`);
  return { ok: true, message: "Finding updated" };
}

export async function createTask(_p: unknown, form: FormData) {
  const user = await requireUser("finding:write");
  const S = z.object({ title: z.string().min(5).max(200), description: z.string().max(2000).optional(), sourceType: z.enum(["FINDING", "VULNERABILITY", "AUDIT", "AGENT", "ARCHITECTURE"]), sourceRef: z.string().max(60).optional(), assigneeEmail: z.email().optional().or(z.literal("")), dueDate: z.coerce.date() });
  const p = S.safeParse(Object.fromEntries(form));
  if (!p.success) return { error: p.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") };
  const [assignee, finding] = await Promise.all([
    p.data.assigneeEmail ? prisma.user.findUnique({ where: { email: p.data.assigneeEmail } }) : null,
    p.data.sourceType === "FINDING" && p.data.sourceRef ? prisma.finding.findUnique({ where: { code: p.data.sourceRef } }) : null,
  ]);
  const n = await prisma.remediationTask.count();
  const t = await prisma.remediationTask.create({ data: { code: `TSK-${String(n + 1).padStart(3, "0")}`, title: p.data.title, description: p.data.description ?? null, sourceType: p.data.sourceType, sourceRef: p.data.sourceRef ?? null, findingId: finding?.id ?? null, assigneeId: assignee?.id ?? null, dueDate: p.data.dueDate, status: "OPEN" } });
  if (assignee) await prisma.notification.create({ data: { userId: assignee.id, title: `Task assigned: ${t.code}`, body: t.title, link: finding ? `/management/gap-analysis/${finding.code}` : null } });
  await audit(user.id, "task.create", "RemediationTask", t.id, { code: t.code, source: p.data.sourceRef });
  revalidatePath("/management/gap-analysis");
  return { ok: true, message: `Created ${t.code}` };
}
