import { describe, it, expect } from "vitest";
import ExcelJS from "exceljs";
import { toXlsx, toPdf } from "@/server/export";

const doc = {
  title: "Test", subtitle: "Synthetic", status: "DRAFT",
  sections: [{ title: "Summary", body: "Cost ₱1,000" }],
  tables: [{ title: "Rows", columns: ["a"], rows: [["=HYPERLINK(\"http://x\")"], ["+cmd"], ["safe"]] }],
};

describe("exports", () => {
  it("neutralises spreadsheet formula injection in XLSX", async () => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await toXlsx(doc)) as never);
    const ws = wb.getWorksheet("Rows")!;
    expect(ws.getCell("A2").value).toBe("'=HYPERLINK(\"http://x\")");
    expect(ws.getCell("A3").value).toBe("'+cmd");
    expect(ws.getCell("A4").value).toBe("safe");
  });
  it("renders a PDF with peso amounts", async () => {
    const pdf = await toPdf(doc);
    expect(Buffer.from(pdf).subarray(0, 4).toString()).toBe("%PDF");
  });
});
