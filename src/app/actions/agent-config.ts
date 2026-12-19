"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/server/db";
import { requireUser, audit } from "@/server/guard";

/** Agent permissions are configurable, but write capabilities stay off: the engine has no write tools. */
export async function configureAgent(_p: unknown, form: FormData) {
  const user = await requireUser("agent:configure");
  const key = z.string().max(40).parse(form.get("key"));
  const enabled = form.get("enabled") === "on";
  const canReadRestricted = form.get("canReadRestricted") === "on";
  const a = await prisma.aiAgent.findUniqueOrThrow({ where: { key } });
  const permissions = { ...((a.permissions ?? {}) as object), canReadRestricted, readOnly: true, canModifyInfrastructure: false, canApproveRiskAcceptance: false, canCloseFindings: false, canSendExternal: false, canCommitFinancially: false };
  await prisma.aiAgent.update({ where: { key }, data: { enabled, permissions } });
  await audit(user.id, "agent.configure", "AiAgent", a.id, { enabled, canReadRestricted });
  revalidatePath(`/intelligence/agents/${key}`);
  return { ok: true, message: "Agent configuration saved" };
}
