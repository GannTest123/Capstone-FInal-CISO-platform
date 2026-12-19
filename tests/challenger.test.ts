import { describe, it, expect } from "vitest";
import { challenge, consolidate, parseOutput, type AgentOutput } from "@/server/ai/orchestrator";

const base = (findings: AgentOutput["findings"], answer = "See findings."): AgentOutput =>
  ({ answer, label: "SUSPECTED", findings, missingEvidence: [], decisionsForCiso: [], action: "ANSWER" }) as AgentOutput;
const f = (title: string, label: string, citations: { kind: string; ref: string; chunkId?: string }[]) =>
  ({ title, label, detail: "d", citations, recommendation: "" }) as unknown as AgentOutput["findings"][number];

describe("Audit Challenger", () => {
  const ctx = {
    retrieved: new Map([["c1", { sectionRef: "Sec. 148" }]]) as never,
    records: new Map([["RSK-001", {}]]) as never,
  };
  it("removes citations that were never retrieved and downgrades unsupported findings", () => {
    const out = base([f("Weak IT governance", "CONFIRMED", [{ kind: "regulation", ref: "Sec. 999" }])]);
    const rep = challenge(out, ctx);
    expect(rep.citationsRemoved).toBe(1);
    expect(rep.downgraded).toBe(1);
    expect(out.findings[0].label).toBe("UNKNOWN");
  });
  it("keeps supported citations", () => {
    const out = base([f("Risk open", "CONFIRMED", [{ kind: "regulation", ref: "Sec. 148", chunkId: "c1" }, { kind: "record", ref: "RSK-001" }])]);
    const rep = challenge(out, ctx);
    expect(rep.citationsRemoved).toBe(0);
    expect(out.findings[0].label).toBe("CONFIRMED");
  });
  it("flags regulatory references in the answer that were not retrieved", () => {
    const out = base([], "Under Sec. 177 the bank must ...");
    const rep = challenge(out, ctx);
    expect(rep.uncitedRefsInAnswer.length).toBe(1);
    expect(out.answer).toContain("Challenger");
  });
});

describe("consolidate", () => {
  it("merges duplicate findings from delegates and keeps the strongest label", () => {
    const merged = consolidate([
      f("[GRC] Missing BCP test", "SUSPECTED", [{ kind: "record", ref: "FND-1" }]),
      f("[THIRD_PARTY] Missing BCP test", "CONFIRMED", [{ kind: "record", ref: "FND-2" }]),
      f("Other", "UNKNOWN", []),
    ]);
    expect(merged.length).toBe(2);
    const m = merged.find((x) => x.title === "Missing BCP test")!;
    expect(m.label).toBe("CONFIRMED");
    expect(m.citations.length).toBe(2);
    expect(m.detail).toMatch(/reported by GRC, THIRD_PARTY/);
  });
});

describe("parseOutput", () => {
  it("falls back to UNKNOWN when the model returns non-JSON", () => {
    expect(parseOutput("plain text").label).toBe("UNKNOWN");
  });
});
