// Dev helper: print a session cookie value for a demo user (for curl smoke tests).
// Usage: npx tsx scripts/dev-token.ts ciso@demo.bank
import "dotenv/config";
import { SignJWT } from "jose";
import { prisma } from "../src/server/db";

async function main() {
const email = process.argv[2] ?? "ciso@demo.bank";
const u = await prisma.user.findUniqueOrThrow({ where: { email } });
const token = await new SignJWT({ sid: crypto.randomUUID(), provider: "credentials" }).setProtectedHeader({ alg: "HS256" }).setSubject(u.id).setIssuedAt().setExpirationTime("1h").sign(new TextEncoder().encode(process.env.SESSION_SECRET!));
console.log(token);
await prisma.$disconnect();
}
main();
