import "server-only";
import { createHash } from "node:crypto";
import { prisma } from "@/server/db";

/**
 * Fixed-window rate limiter backed by Postgres, so a limit holds across serverless instances.
 * Keys can contain an IP address or email, so only a hash is stored. `cost` spends several units at once.
 */
export async function rateLimit(key: string, limit: number, windowMs: number, cost = 1): Promise<{ ok: boolean; retryAfterMs: number }> {
  const id = createHash("sha256").update(key).digest("hex");
  const now = new Date();
  const reset = new Date(now.getTime() + windowMs);
  const [row] = await prisma.$queryRaw<{ count: number; resetAt: Date }[]>`
    INSERT INTO "RateLimit" AS r ("key", "count", "resetAt") VALUES (${id}, ${cost}, ${reset})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN r."resetAt" < ${now} THEN ${cost} ELSE r."count" + ${cost} END,
      "resetAt" = CASE WHEN r."resetAt" < ${now} THEN ${reset} ELSE r."resetAt" END
    RETURNING r."count", r."resetAt"`;
  if (Math.random() < 0.01) await prisma.rateLimit.deleteMany({ where: { resetAt: { lt: now } } });
  return row.count > limit ? { ok: false, retryAfterMs: Math.max(0, row.resetAt.getTime() - now.getTime()) } : { ok: true, retryAfterMs: 0 };
}
