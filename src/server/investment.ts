// Investment proposal builder. Financial figures come only from stored inputs;
// anything missing is reported as INPUT REQUIRED, never estimated.
import type { PrismaClient } from "@/generated/prisma/client";
import { calcAleRosi } from "@/lib/riskmath";

export interface Range { low: number | null; base: number | null; high: number | null }
export interface ProposalInputs { sle?: Range; aroBefore?: Range; aroAfter?: Range; options?: Record<"A" | "B" | "C" | "D", { cost3y: number | null; note: string }> }
export interface ProposalSection { key: string; title: string; body: string; refs: string[] }

const php = (n: number | null | undefined) => (n === null || n === undefined ? "INPUT REQUIRED" : new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", maximumFractionDigits: 0 }).format(n));
const OPTION_LABEL: Record<string, string> = { A_MAINTAIN: "A. Maintain current state", B_OPTIMIZE: "B. Optimise existing security tools", C_PEOPLE_PROCESS: "C. Improve staffing or processes", D_NEW_TECH: "D. Purchase new technology" };

export function rangesFor(inv: { slePhp: unknown; aroBefore: number | null; aroAfter: number | null; proposal: unknown }) {
  const p = (inv.proposal ?? {}) as ProposalInputs;
  const base = (v: number | null): Range => ({ low: null, base: v, high: null });
  return {
    sle: p.sle ?? base(inv.slePhp === null ? null : Number(inv.slePhp)),
    aroBefore: p.aroBefore ?? base(inv.aroBefore),
    aroAfter: p.aroAfter ?? base(inv.aroAfter),
    options: p.options,
  };
}

export function financials(inv: { amountPhp: unknown; tco3yPhp: unknown; slePhp: unknown; aroBefore: number | null; aroAfter: number | null; proposal: unknown }) {
  const r = rangesFor(inv);
  const tco = inv.tco3yPhp === null ? null : Number(inv.tco3yPhp);
  const missing: string[] = [];
  if (r.sle.base === null) missing.push("Single loss expectancy (SLE)");
  if (r.aroBefore.base === null) missing.push("Annual rate of occurrence before (ARO)");
  if (r.aroAfter.base === null) missing.push("Annual rate of occurrence after (ARO)");
  if (tco === null) missing.push("Three-year total cost of ownership (TCO)");
  if (missing.length) return { missing, cases: null, tco, annualCost: null };
  const annualCost = tco! / 3;
  const pick = (x: Range, k: "low" | "base" | "high") => x[k] ?? null;
  const cases = (["low", "base", "high"] as const).filter((k) => pick(r.sle, k) !== null && pick(r.aroBefore, k) !== null && pick(r.aroAfter, k) !== null).map((k) => {
    const res = calcAleRosi({ slePhp: { low: pick(r.sle, k)!, base: pick(r.sle, k)!, high: pick(r.sle, k)! }, aroBefore: { low: pick(r.aroBefore, k)!, base: pick(r.aroBefore, k)!, high: pick(r.aroBefore, k)! }, aroAfter: { low: pick(r.aroAfter, k)!, base: pick(r.aroAfter, k)!, high: pick(r.aroAfter, k)! }, annualCostPhp: annualCost });
    return { ...res.cases[0], case: k };
  });
  return { missing, cases, tco, annualCost };
}

export async function buildProposal(db: PrismaClient, code: string) {
  const inv = await db.investment.findUniqueOrThrow({ where: { code }, include: { roadmap: true } });
  const finding = inv.gapFindingCode ? await db.finding.findUnique({ where: { code: inv.gapFindingCode }, include: { businessService: true, evidence: { include: { evidence: true } }, assets: true } }) : null;
  const fin = financials(inv);
  const r = rangesFor(inv);
  const base = fin.cases?.find((c) => c.case === "base");
  const products = finding ? await db.securityProduct.findMany({ where: { OR: [{ category: { contains: finding.domain.split(" ")[0], mode: "insensitive" } }, { name: { in: finding.recommendation.match(/[A-Z][A-Za-z]+(?: [A-Z][A-Za-z]+)*/g) ?? [] } }] }, take: 4 }) : [];
  const S = (key: string, title: string, body: string, refs: string[] = []): ProposalSection => ({ key, title, body, refs });
  const opt = (k: "A" | "B" | "C" | "D") => r.options?.[k];
  const sections: ProposalSection[] = [
    S("summary", "Executive summary", `${inv.title}. Requested amount ${php(Number(inv.amountPhp))}. Recommended approach: ${OPTION_LABEL[inv.option]}. ${base ? `Base-case ROSI ${(base.rosi * 100).toFixed(0)}% with annual risk reduction of ${php(base.riskReduction)}.` : `ROSI cannot be calculated until these inputs are supplied: ${fin.missing.join(", ")}.`}`, [inv.code]),
    S("problem", "Business problem", inv.problem, [inv.code]),
    S("gap", "Confirmed security gap", finding ? `${finding.code}: ${finding.title} (${finding.severity}, ${finding.classification.replaceAll("_", " ").toLowerCase()}). Verification: ${finding.verification === "VERIFIED" ? "verified with evidence" : "evidence gap, not yet verified; validate before approving spend"}.` : "INPUT REQUIRED: link the proposal to a confirmed finding.", finding ? [finding.code] : []),
    S("services", "Affected business services", finding?.businessService ? `${finding.businessService.name} (criticality ${finding.businessService.criticality}); ${finding.assets.length} affected assets.` : "INPUT REQUIRED", finding?.businessService ? [finding.businessService.code] : []),
    S("evidence", "Supporting evidence", finding && finding.evidence.length ? finding.evidence.map((e) => `${e.evidence.code} ${e.evidence.title}${e.evidence.verified ? "" : " (unverified)"}`).join("; ") : "No evidence attached to the linked finding.", finding?.evidence.map((e) => e.evidence.code) ?? []),
    S("existing", "Existing controls", products.length ? products.map((p) => `${p.name}: ${p.protectedAssets}/${p.eligibleAssets} assets protected, effectiveness ${p.effectiveness}/100, recommendation ${p.recommendation ?? "n/a"}`).join("; ") : "No related products found in the inventory.", products.map((p) => p.code)),
    S("limits", "Limitations of existing controls", finding ? finding.businessImpact : "INPUT REQUIRED", finding ? [finding.code] : []),
    S("current", "Risk of maintaining current state", base ? `Annualised loss expectancy today (base case): ${php(base.aleBefore)} (SLE ${php(r.sle.base)} × ARO ${r.aroBefore.base}).` : `INPUT REQUIRED: ${fin.missing.join(", ")}.`),
    S("alternatives", "Alternative solutions", (["A", "B", "C", "D"] as const).map((k) => `${OPTION_LABEL[{ A: "A_MAINTAIN", B: "B_OPTIMIZE", C: "C_PEOPLE_PROCESS", D: "D_NEW_TECH" }[k]]}: ${opt(k) ? `${php(opt(k)!.cost3y)} over 3 years. ${opt(k)!.note}` : "cost INPUT REQUIRED"}`).join("\n")),
    S("recommended", "Recommended solution", `${OPTION_LABEL[inv.option]}. ${finding?.recommendation ?? ""}`, finding ? [finding.code] : []),
    S("implementation", "Implementation requirements", finding ? `Estimated effort ${finding.effortDays} person-days; owner ${finding.businessService?.ownerName ?? "TBD"}. Roadmap items: ${inv.roadmap.map((x) => `${x.title} (${x.year} Q${x.quarter})`).join("; ") || "none linked"}.` : "INPUT REQUIRED"),
    S("tco", "Three-year total cost of ownership", php(fin.tco)),
    S("reduction", "Expected risk reduction", fin.cases ? fin.cases.map((c) => `${c.case}: ALE ${php(c.aleBefore)} → ${php(c.aleAfter)}, reduction ${php(c.riskReduction)}/yr, ROSI ${(c.rosi * 100).toFixed(0)}%`).join("\n") : `INPUT REQUIRED: ${fin.missing.join(", ")}.`),
    S("residual", "Residual risk", base ? `Residual ALE (base): ${php(base.aleAfter)} per year.` : "INPUT REQUIRED"),
    S("metrics", "Success metrics", finding ? `${finding.validation}. Track the coverage matrix and the linked finding until it is validated.` : "INPUT REQUIRED"),
    S("approval", "Approval requirements", `${Number(inv.amountPhp) >= 10_000_000 ? "CISO, CFO and Board IT Steering Committee" : Number(inv.amountPhp) >= 5_000_000 ? "CISO and CFO" : "CISO"} approval (demo thresholds: ≥₱5M CFO, ≥₱10M Board committee). AI output is advisory and must be reviewed before submission.`),
  ];
  return { inv, finding, fin, ranges: r, sections, optionLabel: OPTION_LABEL[inv.option] };
}
