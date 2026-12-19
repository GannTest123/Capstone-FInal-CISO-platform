import "server-only";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";

export const SESSION_COOKIE = "ciso_session";
const TTL_SECONDS = 8 * 60 * 60; // 8-hour working session

function key() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET must be set (32+ chars). See .env.example");
  return new TextEncoder().encode(s);
}

export interface SessionClaims { sub: string; sid: string; provider: "credentials" | "oidc" }

export async function createSession(userId: string, provider: SessionClaims["provider"] = "credentials") {
  const sid = crypto.randomUUID();
  const token = await new SignJWT({ sid, provider })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(`${TTL_SECONDS}s`)
    .sign(key());
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax", // blocks cross-site POSTs (CSRF); Server Actions also check Origin
    path: "/",
    maxAge: TTL_SECONDS,
  });
}

export async function readSession(): Promise<SessionClaims | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(), { algorithms: ["HS256"] });
    return { sub: String(payload.sub), sid: String(payload.sid), provider: (payload.provider as SessionClaims["provider"]) ?? "credentials" };
  } catch {
    return null;
  }
}

export async function destroySession() {
  (await cookies()).delete(SESSION_COOKIE);
}
