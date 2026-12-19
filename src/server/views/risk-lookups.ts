import { prisma } from "@/server/db";
export async function riskLookups() {
  const [owners, departments, services] = await Promise.all([
    prisma.user.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { email: true, name: true } }),
    prisma.department.findMany({ orderBy: { name: "asc" }, select: { code: true, name: true } }),
    prisma.businessService.findMany({ orderBy: { name: "asc" }, select: { code: true, name: true } }),
  ]);
  return { owners, departments, services };
}
