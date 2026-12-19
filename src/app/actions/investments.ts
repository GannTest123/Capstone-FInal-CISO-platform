"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/server/db";
import { requireUser, audit } from "@/server/guard";

const num = z.preprocess((v) => (v === "" || v === null || v === undefined ? null : Number(v)), z.number().nonnegative().nullable());

/** Save financial inputs entered by a person. Blank stays blank (never filled in automatically). */
export async function saveInvestmentInputs(_p: unknown, form: FormData) {
  const user = await requireUser("investment:write");
  const f = Object.fromEntries(form);
  const S = z.object({
    code: z.string().max(20), tco3y: num,
    sleLow: num, sleBase: num, sleHigh: num, aroBLow: num, aroBBase: num, aroBHigh: num, aroALow: num, aroABase: num, aroAHigh: num,
    optA: num, optB: num, optC: num, optD: num, noteA: z.string().max(500).optional(), noteB: z.string().max(500).optional(), noteC: z.string().max(500).optional(), noteD: z.string().max(500).optional(),
  });
  const p = S.safeParse(f);
  if (!p.success) return { error: p.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") };
  const d = p.data;
  for (const [lo, b, hi, name] of [[d.sleLow, d.sleBase, d.sleHigh, "SLE"], [d.aroBLow, d.aroBBase, d.aroBHigh, "ARO before"], [d.aroALow, d.aroABase, d.aroAHigh, "ARO after"]] as const)
    if (lo !== null && b !== null && hi !== null && !(lo <= b && b <= hi) && name === "SLE") return { error: `${name}: low ≤ base ≤ high` };
  const inv = await prisma.investment.findUniqueOrThrow({ where: { code: d.code } });
  const proposal = {
    ...((inv.proposal ?? {}) as object),
    sle: { low: d.sleLow, base: d.sleBase, high: d.sleHigh }, aroBefore: { low: d.aroBLow, base: d.aroBBase, high: d.aroBHigh }, aroAfter: { low: d.aroALow, base: d.aroABase, high: d.aroAHigh },
    options: { A: { cost3y: d.optA, note: d.noteA ?? "" }, B: { cost3y: d.optB, note: d.noteB ?? "" }, C: { cost3y: d.optC, note: d.noteC ?? "" }, D: { cost3y: d.optD, note: d.noteD ?? "" } },
    inputsBy: user.name, inputsAt: new Date().toISOString(),
  };
  await prisma.investment.update({ where: { code: d.code }, data: { proposal, tco3yPhp: d.tco3y, slePhp: d.sleBase, aroBefore: d.aroBBase, aroAfter: d.aroABase } });
  await audit(user.id, "investment.inputs", "Investment", inv.id, { code: d.code });
  revalidatePath(`/management/investments/${d.code}`);
  return { ok: true, message: "Inputs saved; calculations updated" };
}

export async function setInvestmentStatus(_p: unknown, form: FormData) {
  const user = await requireUser("investment:write");
  const S = z.object({ code: z.string().max(20), status: z.enum(["PROPOSED", "IN_REVIEW", "APPROVED", "REJECTED"]) });
  const p = S.parse(Object.fromEntries(form));
  if (p.status === "APPROVED" && !user.permissions.includes("board:approve")) return { error: "Approval requires the CISO (board:approve)" };
  const inv = await prisma.investment.update({ where: { code: p.code }, data: { status: p.status } });
  await audit(user.id, "investment.status", "Investment", inv.id, p);
  revalidatePath(`/management/investments/${p.code}`);
  return { ok: true, message: `Status: ${p.status}` };
}
