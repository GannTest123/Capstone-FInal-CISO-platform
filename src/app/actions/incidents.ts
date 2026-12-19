"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/server/db";
import { requireUser, audit } from "@/server/guard";

const Create = z.object({
  title: z.string().min(5).max(200), category: z.string().min(2).max(40), severity: z.enum(["CRITICAL", "HIGH", "MEDIUM", "LOW"]),
  serviceCode: z.string().max(40).optional(), lead: z.string().min(2).max(80), summary: z.string().min(5).max(2000), reportableToBsp: z.string().optional(),
});

export async function createIncident(_p: unknown, form: FormData) {
  const user = await requireUser("incident:write");
  const p = Create.safeParse(Object.fromEntries(form));
  if (!p.success) return { error: p.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") };
  const svc = p.data.serviceCode ? await prisma.businessService.findUnique({ where: { code: p.data.serviceCode } }) : null;
  const n = await prisma.incident.count();
  const inc = await prisma.incident.create({ data: {
    code: `INC-${String(n + 1).padStart(3, "0")}`, title: p.data.title, category: p.data.category, severity: p.data.severity, status: "OPEN", detectedAt: new Date(),
    businessServiceId: svc?.id ?? null, lead: p.data.lead, summary: p.data.summary, reportableToBsp: p.data.reportableToBsp === "on",
  } });
  await audit(user.id, "incident.create", "Incident", inc.id, { code: inc.code });
  revalidatePath("/operations/incidents");
  return { ok: true, message: `Created ${inc.code}` };
}

const FLOW: Record<string, string> = { OPEN: "CONTAINED", CONTAINED: "RESOLVED", RESOLVED: "CLOSED" };
export async function advanceIncident(_p: unknown, form: FormData) {
  const user = await requireUser("incident:write");
  const code = z.string().max(20).parse(form.get("code"));
  const inc = await prisma.incident.findUniqueOrThrow({ where: { code } });
  const next = FLOW[inc.status];
  if (!next) return { error: "Incident is already closed" };
  await prisma.incident.update({ where: { code }, data: { status: next, ...(next === "CONTAINED" ? { containedAt: new Date() } : next === "RESOLVED" ? { resolvedAt: new Date() } : {}) } });
  await audit(user.id, "incident.status", "Incident", inc.id, { from: inc.status, to: next });
  revalidatePath("/operations/incidents");
  return { ok: true, message: `${code} → ${next}` };
}
