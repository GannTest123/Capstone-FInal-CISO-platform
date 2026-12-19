"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/server/db";
import { requireUser, audit } from "@/server/guard";
import { addDays, vulnPriority } from "@/lib/riskmath";

const TRANSITIONS: Record<string, string[]> = {
  OPEN: ["IN_PROGRESS", "RISK_EXCEPTION"], IN_PROGRESS: ["REMEDIATED", "RISK_EXCEPTION"], REMEDIATED: ["VERIFIED", "REOPENED"],
  VERIFIED: ["REOPENED"], REOPENED: ["IN_PROGRESS"], RISK_EXCEPTION: ["OPEN"],
};

export async function updateVuln(_p: unknown, form: FormData) {
  const user = await requireUser("vuln:write");
  const S = z.object({ code: z.string().max(40), status: z.string().max(30), jiraKey: z.string().max(40).optional(), rootCause: z.string().max(60).optional() });
  const d = S.parse(Object.fromEntries(form));
  const v = await prisma.vulnerability.findUniqueOrThrow({ where: { code: d.code } });
  const data: Record<string, unknown> = { jiraKey: d.jiraKey || null, rootCause: d.rootCause || null };
  if (d.status !== v.status) {
    if (!TRANSITIONS[v.status]?.includes(d.status)) return { error: `Cannot move from ${v.status} to ${d.status}` };
    data.status = d.status;
    const now = new Date();
    if (d.status === "REMEDIATED") data.remediatedAt = now;
    if (d.status === "VERIFIED") {
      // Validation rule: verification must be done by someone other than the remediator.
      const lastRemediator = await prisma.auditLog.findFirst({ where: { entityType: "Vulnerability", entityId: v.id, action: "vuln.status", detail: { path: ["to"], equals: "REMEDIATED" } }, orderBy: { createdAt: "desc" } });
      if (lastRemediator?.actorId === user.id) return { error: "Validation rule: the person who remediated cannot verify the fix" };
      data.verifiedAt = now;
    }
    if (d.status === "REOPENED") {
      data.reopenedCount = v.reopenedCount + 1; data.remediatedAt = null; data.verifiedAt = null;
      const pol = await prisma.slaPolicy.findUnique({ where: { severity: v.severity } });
      if (pol?.reopenResets) data.slaDueAt = addDays(now, pol.days, pol.calendar as "BUSINESS" | "CALENDAR");
    }
  }
  await prisma.vulnerability.update({ where: { id: v.id }, data });
  await audit(user.id, "vuln.status", "Vulnerability", v.id, { from: v.status, to: data.status ?? v.status, jiraKey: d.jiraKey });
  revalidatePath(`/operations/vulnerabilities/${d.code}`);
  return { ok: true };
}

const ImportRow = z.object({
  title: z.string().min(3).max(200), cve: z.string().max(30).optional().or(z.literal("")), cvss: z.coerce.number().min(0).max(10), epss: z.coerce.number().min(0).max(1),
  kev: z.string().optional(), severity: z.enum(["CRITICAL", "HIGH", "MEDIUM", "LOW"]), assetCode: z.string().max(40), jiraKey: z.string().max(40).optional().or(z.literal("")),
});

/** CSV import of scanner findings: title,cve,cvss,epss,kev,severity,assetCode,jiraKey */
export async function importVulns(_p: unknown, form: FormData) {
  const user = await requireUser("vuln:write");
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a CSV file" };
  if (file.size > 2 * 1024 * 1024) return { error: "CSV larger than 2 MB" };
  const lines = (await file.text()).split(/\r?\n/).filter((l) => l.trim());
  const header = lines.shift()?.split(",").map((h) => h.trim()) ?? [];
  const errors: string[] = []; let created = 0;
  const now = new Date();
  const count = await prisma.vulnerability.count();
  for (const [i, line] of lines.slice(0, 1000).entries()) {
    const cells = line.split(",").map((c) => c.trim());
    const parsed = ImportRow.safeParse(Object.fromEntries(header.map((h, j) => [h, cells[j]])));
    if (!parsed.success) { errors.push(`Row ${i + 2}: ${parsed.error.issues[0]?.path.join(".")} ${parsed.error.issues[0]?.message}`); continue; }
    const r = parsed.data;
    const asset = await prisma.asset.findUnique({ where: { code: r.assetCode } });
    if (!asset) { errors.push(`Row ${i + 2}: unknown asset ${r.assetCode}`); continue; }
    const pol = await prisma.slaPolicy.findUnique({ where: { severity: r.severity } });
    const kev = /^(1|true|yes)$/i.test(r.kev ?? "");
    await prisma.vulnerability.create({ data: {
      code: `VUL-${String(count + created + 1).padStart(4, "0")}`, title: r.title, cve: r.cve || null, cvss: r.cvss, epss: r.epss, kev, severity: r.severity,
      assetId: asset.id, departmentId: asset.departmentId, jiraKey: r.jiraKey || null, status: "OPEN", detectedAt: now,
      slaDueAt: addDays(now, pol?.days ?? 30, (pol?.calendar ?? "CALENDAR") as "BUSINESS" | "CALENDAR"), source: "IMPORT",
      priorityScore: vulnPriority({ cvss: r.cvss, epss: r.epss, kev, assetCriticality: asset.criticality, internetFacing: asset.internetFacing }),
    } });
    created++;
  }
  await audit(user.id, "vuln.import", "Vulnerability", null, { created, errors: errors.length });
  revalidatePath("/operations/vulnerabilities");
  return { ok: true, created, errors: errors.slice(0, 10) };
}
