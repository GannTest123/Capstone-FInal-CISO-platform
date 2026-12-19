import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { prisma } from "./db";
import { readSession } from "./auth/session";
import { loadSessionUser } from "./users";
import { can, type Permission, type SessionUser } from "@/lib/rbac";

/** Current user for this request (memoised per render). */
export const currentUser = cache(async (): Promise<SessionUser | null> => {
  const s = await readSession();
  if (!s) return null;
  return loadSessionUser(prisma, { id: s.sub });
});

export class AuthzError extends Error {
  constructor(public perm: string) { super(`Not authorised: requires ${perm}`); }
}

/** For pages: redirect to login when signed out, to /forbidden when lacking a permission. */
export async function requirePage(perm?: Permission): Promise<SessionUser> {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (perm && !can(user, perm)) redirect(`/forbidden?need=${encodeURIComponent(perm)}`);
  return user;
}

/** For server actions and route handlers: throw instead of redirecting. */
export async function requireUser(perm?: Permission): Promise<SessionUser> {
  const user = await currentUser();
  if (!user) throw new AuthzError("an active session");
  if (perm && !can(user, perm)) throw new AuthzError(perm);
  return user;
}

export async function audit(actorId: string | null, action: string, entityType: string, entityId: string | null, detail: Record<string, unknown> = {}) {
  await prisma.auditLog.create({ data: { actorId, action, entityType, entityId, detail: detail as object } });
}
