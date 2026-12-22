import { describe, it, expect, afterEach } from "vitest";
import { normaliseQuestion, cacheTtlHours } from "@/server/ai/cache";

describe("response cache", () => {
  afterEach(() => { delete process.env.AI_CACHE_TTL_HOURS; });
  it("treats case, spacing and trailing punctuation as the same question", () => {
    const a = normaliseQuestion("What are our top ten cybersecurity gaps?");
    expect(normaliseQuestion("  WHAT are our   top ten cybersecurity gaps ")).toBe(a);
    expect(normaliseQuestion("What are our top ten cybersecurity gaps?!")).toBe(a);
  });
  it("keeps different questions apart", () => {
    expect(normaliseQuestion("What risks should I present to the board?")).not.toBe(normaliseQuestion("What risks should I accept?"));
  });
  it("masks PII before the question becomes part of a key", () => {
    expect(normaliseQuestion("Is juan@example.com in scope?")).not.toContain("juan@example.com");
  });
  it("reads the TTL from AI_CACHE_TTL_HOURS, 24 by default, 0 turns it off", () => {
    expect(cacheTtlHours()).toBe(24);
    process.env.AI_CACHE_TTL_HOURS = "0"; expect(cacheTtlHours()).toBe(0);
    process.env.AI_CACHE_TTL_HOURS = "junk"; expect(cacheTtlHours()).toBe(24);
  });
});
