"use server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { headers, cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/server/db";
import { createSession, destroySession, readSession } from "@/server/auth/session";
import { rateLimit } from "@/server/ratelimit";
import { audit } from "@/server/guard";

let dummyHash: string | null = null;
const LoginSchema = z.object({ email: z.email().trim().toLowerCase(), password: z.string().min(1).max(200) });

export async function login(_prev: { error?: string } | undefined, form: FormData) {
  const parsed = LoginSchema.safeParse({ email: form.get("email"), password: form.get("password") });
  if (!parsed.success) return { error: "Enter a valid email and password." };
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const rl = await rateLimit(`login:${ip}:${parsed.data.email}`, 5, 60_000);
  if (!rl.ok) return { error: `Too many attempts. Try again in ${Math.ceil(rl.retryAfterMs / 1000)}s.` };
  const user = await prisma.user.findUnique({ where: { email: parsed.data.email } });
  // Compare against a dummy hash when the user doesn't exist, so timing doesn't reveal accounts.
  const ok = await bcrypt.compare(parsed.data.password, user?.passwordHash ?? (dummyHash ??= await bcrypt.hash("not-a-real-password", 10)));
  if (!user || !user.active || !ok) {
    await audit(user?.id ?? null, "auth.login_failed", "User", user?.id ?? null, { email: parsed.data.email });
    return { error: "Invalid email or password." };
  }
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await createSession(user.id);
  await audit(user.id, "auth.login", "User", user.id);
  redirect("/executive/overview");
}

export async function logout() {
  const s = await readSession();
  if (s) await audit(s.sub, "auth.logout", "User", s.sub);
  await destroySession();
  redirect("/login");
}

export async function setTheme(theme: "light" | "dark") {
  (await cookies()).set("theme", theme === "light" ? "light" : "dark", { path: "/", sameSite: "lax", maxAge: 31536000 });
}
