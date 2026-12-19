// Deterministic risk and finance maths. The AI never produces these numbers;
// agents call these functions as tools and quote the results.

export const EFFECTIVENESS_REDUCTION: Record<string, number> = {
  EFFECTIVE: 2,
  PARTIALLY_EFFECTIVE: 1,
  INEFFECTIVE: 0,
};

export function clamp15(n: number) {
  return Math.max(1, Math.min(5, Math.round(n)));
}

/** 5x5 matrix rating bands (configurable in System Settings; these are defaults). */
export function rating(score: number): "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" {
  if (score >= 20) return "CRITICAL";
  if (score >= 12) return "HIGH";
  if (score >= 6) return "MEDIUM";
  return "LOW";
}

export interface ScoreRiskInput { likelihood: number; impact: number; controlEffectiveness: keyof typeof EFFECTIVENESS_REDUCTION }
export function scoreRisk({ likelihood, impact, controlEffectiveness }: ScoreRiskInput) {
  if (![likelihood, impact].every((v) => Number.isInteger(v) && v >= 1 && v <= 5))
    throw new Error("likelihood and impact must be integers from 1 to 5");
  if (!(controlEffectiveness in EFFECTIVENESS_REDUCTION)) throw new Error("controlEffectiveness must be EFFECTIVE, PARTIALLY_EFFECTIVE or INEFFECTIVE");
  const red = EFFECTIVENESS_REDUCTION[controlEffectiveness];
  const inherent = likelihood * impact;
  // Controls reduce likelihood first (preventive), then impact for the remainder.
  const residualLikelihood = clamp15(likelihood - red);
  const residualImpact = clamp15(impact - Math.max(0, red - (likelihood - 1)));
  const residual = residualLikelihood * residualImpact;
  return {
    inherentScore: inherent, inherentRating: rating(inherent),
    residualLikelihood, residualImpact, residualScore: residual, residualRating: rating(residual),
    method: "5x5 matrix; residual likelihood reduced by 2 (effective), 1 (partially effective) or 0 (ineffective) controls",
  };
}

export interface AleInput {
  slePhp: { low: number; base: number; high: number };
  aroBefore: { low: number; base: number; high: number };
  aroAfter: { low: number; base: number; high: number };
  annualCostPhp: number; // annualised cost of the control (TCO / years)
}

/** ALE = SLE × ARO; ROSI = (ALE_before − ALE_after − cost) / cost. Returns low/base/high cases. */
export function calcAleRosi(input: AleInput) {
  const nums = [input.annualCostPhp, ...Object.values(input.slePhp), ...Object.values(input.aroBefore), ...Object.values(input.aroAfter)];
  if (nums.some((n) => typeof n !== "number" || !Number.isFinite(n) || n < 0)) throw new Error("All financial inputs must be supplied as non-negative numbers");
  if (input.annualCostPhp === 0) throw new Error("annualCostPhp must be greater than zero");
  const out = (["low", "base", "high"] as const).map((k) => {
    const aleBefore = input.slePhp[k] * input.aroBefore[k];
    const aleAfter = input.slePhp[k] * input.aroAfter[k];
    const reduction = aleBefore - aleAfter;
    const rosi = (reduction - input.annualCostPhp) / input.annualCostPhp;
    return { case: k, aleBefore, aleAfter, riskReduction: reduction, rosi: Math.round(rosi * 1000) / 1000 };
  });
  return { cases: out, currency: "PHP", formula: "ALE = SLE × ARO; ROSI = (ALE_before − ALE_after − annual cost) / annual cost" };
}

/** Required inputs check used by agents: lists what is missing instead of inventing numbers. */
export function missingFinancialInputs(partial: Partial<Record<"sle" | "aroBefore" | "aroAfter" | "annualCost", unknown>>) {
  return (["sle", "aroBefore", "aroAfter", "annualCost"] as const).filter((k) => partial[k] === undefined || partial[k] === null);
}

/** Add business or calendar days. */
export function addDays(start: Date, days: number, calendar: "BUSINESS" | "CALENDAR") {
  const d = new Date(start);
  if (calendar === "CALENDAR") { d.setUTCDate(d.getUTCDate() + days); return d; }
  let added = 0;
  while (added < days) {
    d.setUTCDate(d.getUTCDate() + 1);
    const wd = d.getUTCDay();
    if (wd !== 0 && wd !== 6) added++;
  }
  return d;
}

/** Risk-based vulnerability priority (0-100): CVSS, EPSS, KEV and asset criticality. */
export function vulnPriority(v: { cvss: number; epss: number; kev: boolean; assetCriticality: number; internetFacing: boolean }) {
  const s = v.cvss * 4 + v.epss * 25 + (v.kev ? 15 : 0) + v.assetCriticality * 3 + (v.internetFacing ? 5 : 0);
  return Math.min(100, Math.round(s));
}
