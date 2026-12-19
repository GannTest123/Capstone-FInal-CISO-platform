import "server-only";
// Fixed-window in-memory rate limiter. Good for a single instance; with more
// than one app instance, back it with Redis (REDIS_URL) — see docs/deployment.md.
const buckets = new Map<string, { count: number; reset: number }>();

export function rateLimit(key: string, limit: number, windowMs: number): { ok: boolean; retryAfterMs: number } {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.reset < now) {
    buckets.set(key, { count: 1, reset: now + windowMs });
    return { ok: true, retryAfterMs: 0 };
  }
  b.count++;
  return b.count > limit ? { ok: false, retryAfterMs: b.reset - now } : { ok: true, retryAfterMs: 0 };
}
