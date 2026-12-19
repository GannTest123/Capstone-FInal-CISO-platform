import type { PrismaClient } from "@/generated/prisma/client";
import type { SessionUser } from "@/lib/rbac";

export async function loadSessionUser(db: PrismaClient, where: { id?: string; email?: string }): Promise<SessionUser | null> {
  const u = await db.user.findFirst({ where: { ...where, active: true }, include: { role: true, department: true } });
  if (!u) return null;
  return { id: u.id, email: u.email, name: u.name, roleKey: u.role.key, roleName: u.role.name, departmentId: u.departmentId, departmentCode: u.department.code, permissions: u.role.permissions };
}
