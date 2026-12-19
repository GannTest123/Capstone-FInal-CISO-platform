import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { pdfTextJs } from "../src/server/rag/pdf";

describe("JavaScript PDF reader (hosts without pdftotext)", () => {
  it("reads a regulation PDF with line breaks kept", async () => {
    const text = await pdfTextJs(await readFile("corpus/morb-2023-app-113.pdf"));
    expect(text).toMatch(/EMV/);
    expect(text).toMatch(/liability shift/i);
    expect(text.split("\n").length).toBeGreaterThan(50);
  });
});
