"use server";
import { prisma } from "@/server/db";
import { requireUser } from "@/server/guard";

export async function markNotificationsRead() {
  const user = await requireUser();
  await prisma.notification.updateMany({ where: { userId: user.id, read: false }, data: { read: true } });
}
