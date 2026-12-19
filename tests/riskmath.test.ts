import { describe, it, expect } from "vitest";
import { scoreRisk, rating, calcAleRosi, missingFinancialInputs, addDays, vulnPriority } from "@/lib/riskmath";

describe("scoreRisk (5x5 matrix)", () => {
  it("computes inherent and residual scores", () => {
    const r = scoreRisk({ likelihood: 4, impact: 5, controlEffectiveness: "PARTIALLY_EFFECTIVE" });
    expect(r.inherentScore).toBe(20);
    expect(r.inherentRating).toBe("CRITICAL");
    expect(r.residualLikelihood).toBe(3);
    expect(r.residualScore).toBe(15);
    expect(r.residualRating).toBe("HIGH");
  });
  it("ineffective controls leave residual equal to inherent", () => {
    const r = scoreRisk({ likelihood: 3, impact: 3, controlEffectiveness: "INEFFECTIVE" });
    expect(r.residualScore).toBe(r.inherentScore);
  });
  it("never drops below 1x1", () => {
    const r = scoreRisk({ likelihood: 1, impact: 1, controlEffectiveness: "EFFECTIVE" });
    expect(r.residualScore).toBe(1);
  });
  it("rejects out-of-range input instead of guessing", () => {
    expect(() => scoreRisk({ likelihood: 6, impact: 2, controlEffectiveness: "EFFECTIVE" })).toThrow();
    expect(() => scoreRisk({ likelihood: 2.5, impact: 2, controlEffectiveness: "EFFECTIVE" })).toThrow();
  });
  it("uses the default rating bands", () => {
    expect([rating(25), rating(12), rating(6), rating(5)]).toEqual(["CRITICAL", "HIGH", "MEDIUM", "LOW"]);
  });
});

describe("calcAleRosi", () => {
  const input = {
    slePhp: { low: 1_000_000, base: 2_000_000, high: 4_000_000 },
    aroBefore: { low: 0.5, base: 1, high: 2 },
    aroAfter: { low: 0.1, base: 0.2, high: 0.5 },
    annualCostPhp: 500_000,
  };
  it("computes ALE and ROSI for each case", () => {
    const base = calcAleRosi(input).cases.find((c) => c.case === "base")!;
    expect(base.aleBefore).toBe(2_000_000);
    expect(base.aleAfter).toBe(400_000);
    expect(base.riskReduction).toBe(1_600_000);
    expect(base.rosi).toBeCloseTo(2.2, 3);
  });
  it("refuses missing or invalid financial inputs (never invents numbers)", () => {
    expect(() => calcAleRosi({ ...input, annualCostPhp: 0 })).toThrow();
    expect(() => calcAleRosi({ ...input, slePhp: { ...input.slePhp, base: NaN } })).toThrow();
    expect(missingFinancialInputs({ sle: 1, aroBefore: 1 })).toEqual(["aroAfter", "annualCost"]);
  });
});

describe("SLA dates and vulnerability priority", () => {
  it("adds business days skipping weekends", () => {
    // Fri 2026-12-18 + 5 business days = Fri 2026-12-25
    expect(addDays(new Date("2026-12-18T00:00:00Z"), 5, "BUSINESS").toISOString().slice(0, 10)).toBe("2026-12-25");
    expect(addDays(new Date("2026-12-18T00:00:00Z"), 5, "CALENDAR").toISOString().slice(0, 10)).toBe("2026-12-23");
  });
  it("ranks a KEV, internet-facing critical above an internal medium and stays within 0-100", () => {
    const hi = vulnPriority({ cvss: 10, epss: 1, kev: true, assetCriticality: 5, internetFacing: true });
    const lo = vulnPriority({ cvss: 5, epss: 0.01, kev: false, assetCriticality: 2, internetFacing: false });
    expect(hi).toBe(100);
    expect(lo).toBeLessThan(hi);
  });
});
