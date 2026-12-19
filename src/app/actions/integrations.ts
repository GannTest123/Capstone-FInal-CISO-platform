"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/server/db";
import { requireUser, audit } from "@/server/guard";
import { runSync } from "@/server/integrations";

export async function syncIntegration(form: FormData) {
  const user = await requireUser("integration:read");
  if (!user.permissions.includes("admin:write") && !user.permissions.includes("scope:all")) throw new Error("Not authorised: requires admin:write");
  const key = z.string().max(40).parse(form.get("key"));
  await runSync(prisma, key);
  await audit(user.id, "integration.sync", "Integration", key);
  revalidatePath("/intelligence/integrations");
}
