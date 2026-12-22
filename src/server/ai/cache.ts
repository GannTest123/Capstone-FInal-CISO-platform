import { createHash } from "node:crypto";
import type { PrismaClient } from "@/generated/prisma/client";
import type { SessionUser } from "@/lib/rbac";
import { maskPii } from "./guardrails";

/**
 * Response cache for the AI Deputy CISO (docs/evaluation/caching.md).
 *
 * What is cached: the final answer of a FIRST-TURN question (no conversation history), only when the
 * run SUCCEEDED. Follow-ups are never cached, because their answer depends on the conversation.
 *
 * Key: agent + normalised, PII-masked question + the user's access scope (role, department, permissions)
 * + provider + model + prompt variant + number of regulation passages. A user never receives an answer
 * built from records they cannot see, and a model, prompt or corpus change starts a new key.
 *
 * Invalidation: an entry is ignored when (1) it is older than AI_CACHE_TTL_HOURS (default 24), or
 * (2) any data change has been audited since it was stored (every write action calls audit(); agent
 * questions and sign-ins are excluded), so answers never quote stale bank records. AI_CACHE_TTL_HOURS=0
 * turns the cache off.
 */
export const cacheTtlHours = () => { const v = Number(process.env.AI_CACHE_TTL_HOURS ?? 24); return Number.isFinite(v) && v >= 0 ? v : 24; };

export function normaliseQuestion(q: string): string {
  return maskPii(q).masked.toLowerCase().replace(/[\s]+/g, " ").replace(/[?.!\s]+$/, "").trim();
}

export async function cacheKey(db: PrismaClient, p: { agentKey: string; question: string; user: SessionUser; provider: string; model: string; variant: string }): Promise<string> {
  const corpus = await db.documentChunk.count();
  const scope = { role: p.user.roleKey, dept: p.user.departmentId, perms: [...p.user.permissions].sort() };
  const raw = JSON.stringify({ v: 1, a: p.agentKey, q: normaliseQuestion(p.question), scope, pr: p.provider, m: p.model, pv: p.variant, corpus });
  return createHash("sha256").update(raw).digest("hex");
}

export interface CachedAnswer { content: string; payload: Record<string, unknown>; executionId: string | null; createdAt: Date; hits: number }

export async function getCached(db: PrismaClient, key: string, now = new Date()): Promise<CachedAnswer | null> {
  if (cacheTtlHours() === 0) return null;
  const e = await db.aiResponseCache.findUnique({ where: { key } });
  if (!e || e.expiresAt <= now) return null;
  const writes = await db.auditLog.count({ where: { createdAt: { gt: e.createdAt }, NOT: [{ action: { startsWith: "agent." } }, { action: { startsWith: "auth." } }] } });
  if (writes > 0) { await db.aiResponseCache.delete({ where: { key } }).catch(() => {}); return null; }
  await db.aiResponseCache.update({ where: { key }, data: { hits: { increment: 1 }, lastHitAt: now } });
  return { content: e.content, payload: e.payload as Record<string, unknown>, executionId: e.executionId, createdAt: e.createdAt, hits: e.hits + 1 };
}

export async function putCached(db: PrismaClient, key: string, agentKey: string, content: string, payload: Record<string, unknown>, executionId: string | null, now = new Date()) {
  const ttl = cacheTtlHours();
  if (ttl === 0) return;
  const expiresAt = new Date(now.getTime() + ttl * 3_600_000);
  await db.aiResponseCache.upsert({ where: { key }, create: { key, agentKey, content, payload: payload as object, executionId, createdAt: now, expiresAt }, update: { content, payload: payload as object, executionId, createdAt: now, expiresAt, hits: 0, lastHitAt: null } });
  // Housekeeping: drop expired entries so the table stays small.
  await db.aiResponseCache.deleteMany({ where: { expiresAt: { lt: now } } });
}
