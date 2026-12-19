"use server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { prisma } from "@/server/db";
import { requireUser, audit } from "@/server/guard";
import { PERMISSIONS } from "@/lib/rbac";

const errs = (e: z.ZodError) => ({ error: e.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") });

export async function createUser(_p: unknown, form: FormData) {
  const admin = await requireUser("admin:write");
  const S = z.object({ email: z.email().toLowerCase(), name: z.string().min(2).max(80), roleKey: z.string().max(40), departmentCode: z.string().max(20), password: z.string().min(12).max(200) });
  const p = S.safeParse(Object.fromEntries(form));
  if (!p.success) return errs(p.error);
  const [role, dept] = await Promise.all([prisma.role.findUnique({ where: { key: p.data.roleKey } }), prisma.department.findUnique({ where: { code: p.data.departmentCode } })]);
  if (!role || !dept) return { error: "Unknown role or department" };
  if (await prisma.user.findUnique({ where: { email: p.data.email } })) return { error: "A user with that email exists" };
  const u = await prisma.user.create({ data: { email: p.data.email, name: p.data.name, roleId: role.id, departmentId: dept.id, passwordHash: await bcrypt.hash(p.data.password, 12) } });
  await audit(admin.id, "admin.user_create", "User", u.id, { email: u.email, role: role.key });
  revalidatePath("/admin/users");
  return { ok: true, message: `Created ${u.email}` };
}

export async function updateUser(_p: unknown, form: FormData) {
  const admin = await requireUser("admin:write");
  const S = z.object({ id: z.string().max(40), roleKey: z.string().max(40), active: z.enum(["true", "false"]) });
  const p = S.safeParse(Object.fromEntries(form));
  if (!p.success) return errs(p.error);
  if (p.data.id === admin.id && (p.data.active === "false" || p.data.roleKey !== admin.roleKey)) return { error: "You cannot deactivate yourself or change your own role" };
  const role = await prisma.role.findUnique({ where: { key: p.data.roleKey } });
  if (!role) return { error: "Unknown role" };
  const u = await prisma.user.update({ where: { id: p.data.id }, data: { roleId: role.id, active: p.data.active === "true" } });
  await audit(admin.id, "admin.user_update", "User", u.id, { role: role.key, active: u.active });
  revalidatePath("/admin/users");
  return { ok: true, message: `Updated ${u.email}` };
}

export async function updateRolePermissions(_p: unknown, form: FormData) {
  const admin = await requireUser("admin:write");
  const key = z.string().max(40).parse(form.get("key"));
  const perms = form.getAll("perm").map(String).filter((x) => (PERMISSIONS as readonly string[]).includes(x));
  const role = await prisma.role.findUniqueOrThrow({ where: { key } });
  if (key === "SYSTEM_ADMIN" && !perms.includes("admin:write")) return { error: "System Administrator must keep admin:write (lock-out guard)" };
  if (role.readOnly && perms.some((x) => x.endsWith(":write") || x.includes("approve") || x.includes("submit") || x.includes("review"))) return { error: `${role.name} is a read-only role` };
  if (key === "SYSTEM_ADMIN" && perms.some((x) => x.startsWith("acceptance:") || x === "board:approve" || x === "report:approve")) return { error: "Separation of duties: administrators cannot hold security approval permissions" };
  await prisma.role.update({ where: { key }, data: { permissions: perms } });
  await audit(admin.id, "admin.role_update", "Role", role.id, { key, added: perms.filter((x) => !role.permissions.includes(x)), removed: role.permissions.filter((x) => !perms.includes(x)) });
  revalidatePath("/admin/roles");
  return { ok: true, message: `${role.name}: ${perms.length} permissions saved` };
}

export async function updateSla(_p: unknown, form: FormData) {
  const user = await requireUser("admin:read");
  if (!user.permissions.includes("admin:write") && !user.permissions.includes("vuln:write")) return { error: "Requires admin:write or vuln:write" };
  const S = z.object({ severity: z.enum(["CRITICAL", "HIGH", "MEDIUM", "LOW"]), days: z.coerce.number().int().min(1).max(365), calendar: z.enum(["BUSINESS", "CALENDAR"]), startEvent: z.enum(["DETECTED", "TRIAGED", "ASSIGNED"]), pauseConditions: z.string().max(1000), reopenResets: z.string().optional(), validationRule: z.string().min(5).max(500) });
  const p = S.safeParse(Object.fromEntries(form));
  if (!p.success) return errs(p.error);
  const d = p.data;
  const pol = await prisma.slaPolicy.update({ where: { severity: d.severity }, data: { days: d.days, calendar: d.calendar, startEvent: d.startEvent, pauseConditions: d.pauseConditions.split("\n").map((s) => s.trim()).filter(Boolean), reopenResets: d.reopenResets === "on", validationRule: d.validationRule } });
  await audit(user.id, "admin.sla_update", "SlaPolicy", pol.id, d);
  revalidatePath("/admin/sla");
  return { ok: true, message: `${d.severity} SLA saved (applies to new and reopened findings)` };
}

const SETTING_SCHEMAS: Record<string, z.ZodType> = {
  riskMatrix: z.object({ size: z.literal(5), bands: z.object({ LOW: z.number().int().min(1), MEDIUM: z.number().int(), HIGH: z.number().int(), CRITICAL: z.number().int().max(25) }) }),
  retention: z.object({ auditLogDays: z.number().int().min(365).max(3650), agentTracesDays: z.number().int().min(7).max(3650), conversationsDays: z.number().int().min(1).max(3650) }),
  ai: z.object({ provider: z.enum(["mock", "anthropic", "bedrock", "openai"]), maxToolCallsPerTurn: z.number().int().min(1).max(20), defaultPromptVariant: z.enum(["A", "B", "C"]) }),
};

export async function updateSetting(_p: unknown, form: FormData) {
  const admin = await requireUser("admin:write");
  const key = z.string().max(40).parse(form.get("key"));
  const schema = SETTING_SCHEMAS[key];
  if (!schema) return { error: "This setting is read-only" };
  let json: unknown;
  try { json = JSON.parse(String(form.get("value"))); } catch { return { error: "Value must be valid JSON" }; }
  const p = schema.safeParse(json);
  if (!p.success) return errs(p.error);
  await prisma.systemSetting.update({ where: { key }, data: { value: p.data as object } });
  await audit(admin.id, "admin.setting_update", "SystemSetting", key, { value: p.data });
  revalidatePath("/admin/settings");
  return { ok: true, message: `${key} saved` };
}

export async function updateWorkflow(_p: unknown, form: FormData) {
  const admin = await requireUser("admin:write");
  const key = z.string().max(40).parse(form.get("key"));
  let rules: unknown;
  try { rules = JSON.parse(String(form.get("rules"))); } catch { return { error: "Rules must be valid JSON" }; }
  const R = z.record(z.string(), z.union([z.boolean(), z.number(), z.string()]));
  const p = R.safeParse(rules);
  if (!p.success) return { error: "Rules must be a flat object of booleans, numbers or strings" };
  if (key === "RISK_ACCEPTANCE" && p.data.independentApproval === false) return { error: "Independent approval cannot be switched off (separation of duties)" };
  if (key === "AGENT_RECOMMENDATION" && p.data.humanApprovalRequired === false) return { error: "Human approval of AI recommendations cannot be switched off" };
  await prisma.workflowConfig.update({ where: { key }, data: { rules: p.data } });
  await audit(admin.id, "admin.workflow_update", "WorkflowConfig", key, { rules: p.data });
  revalidatePath("/admin/workflows");
  return { ok: true, message: "Workflow rules saved" };
}
