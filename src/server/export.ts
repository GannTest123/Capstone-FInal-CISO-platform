// Document exporters shared by investment proposals and reports.
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { Document, Packer, Paragraph, HeadingLevel, TextRun, Table, TableRow, TableCell, WidthType } from "docx";
import ExcelJS from "exceljs";
import PptxGenJS from "pptxgenjs";

export interface ExportTable { title: string; columns: string[]; rows: (string | number)[][] }
export interface ExportDoc { title: string; subtitle: string; status: string; sections: { title: string; body: string }[]; tables?: ExportTable[] }

const FOOT = "SYNTHETIC DEMONSTRATION DATA - Bangko Demo Digital Bank (fictional)";
// Standard PDF fonts only cover WinAnsi; map the few characters we use.
const ansi = (s: string) => s.replaceAll("₱", "PHP ").replaceAll("→", "->").replaceAll("≥", ">=").replaceAll("≤", "<=").replaceAll("×", "x").replaceAll("–", "-").replaceAll("—", "-").replaceAll("“", '"').replaceAll("”", '"').replaceAll("’", "'").replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, "?");

export async function toPdf(d: ExportDoc): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica), bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const W = 595, H = 842, M = 50, LH = 13;
  let page = pdf.addPage([W, H]); let y = H - M;
  const foot = () => page.drawText(FOOT, { x: M, y: 25, size: 7, font, color: rgb(0.45, 0.45, 0.5) });
  foot();
  const ensure = (h: number) => { if (y - h < 50) { page = pdf.addPage([W, H]); foot(); y = H - M; } };
  const wrap = (text: string, size: number, f = font, width = W - 2 * M) => {
    const out: string[] = [];
    for (const para of ansi(text).split("\n")) {
      let line = "";
      for (const word of para.split(/\s+/)) { const t = line ? line + " " + word : word; if (f.widthOfTextAtSize(t, size) > width && line) { out.push(line); line = word; } else line = t; }
      out.push(line);
    }
    return out;
  };
  const write = (text: string, size = 10, f = font, color = rgb(0.1, 0.1, 0.15)) => { for (const l of wrap(text, size, f)) { ensure(LH); page.drawText(l, { x: M, y, size, font: f, color }); y -= size + 3; } };
  write(d.title, 16, bold); write(d.subtitle, 9, font, rgb(0.4, 0.4, 0.45)); write(`Status: ${d.status}`, 9, bold, d.status === "APPROVED" ? rgb(0.02, 0.5, 0.3) : rgb(0.7, 0.4, 0)); y -= 6;
  for (const s of d.sections) { ensure(30); y -= 4; write(s.title, 11.5, bold); write(s.body, 9.5); }
  for (const t of d.tables ?? []) {
    ensure(40); y -= 6; write(t.title, 11.5, bold);
    const cw = (W - 2 * M) / t.columns.length;
    const row = (cells: (string | number)[], f = font) => { ensure(LH); cells.forEach((c, i) => page.drawText(ansi(String(c)).slice(0, Math.floor(cw / 4.6)), { x: M + i * cw, y, size: 8, font: f })); y -= 11; };
    row(t.columns, bold); t.rows.slice(0, 60).forEach((r) => row(r));
  }
  return pdf.save();
}

export async function toDocx(d: ExportDoc): Promise<Buffer> {
  const children: (Paragraph | Table)[] = [
    new Paragraph({ text: d.title, heading: HeadingLevel.TITLE }),
    new Paragraph({ children: [new TextRun({ text: d.subtitle, italics: true, size: 18 })] }),
    new Paragraph({ children: [new TextRun({ text: `Status: ${d.status}`, bold: true })] }),
    new Paragraph({ children: [new TextRun({ text: FOOT, size: 16, color: "7C3AED" })] }),
  ];
  for (const s of d.sections) {
    children.push(new Paragraph({ text: s.title, heading: HeadingLevel.HEADING_2 }));
    for (const line of s.body.split("\n")) children.push(new Paragraph({ text: line }));
  }
  for (const t of d.tables ?? []) {
    children.push(new Paragraph({ text: t.title, heading: HeadingLevel.HEADING_2 }));
    children.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [t.columns, ...t.rows.slice(0, 200)].map((r, i) => new TableRow({ children: r.map((c) => new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: String(c), bold: i === 0, size: 16 })] })] })) })) }));
  }
  return Packer.toBuffer(new Document({ creator: "CISO Command Center (synthetic demo)", title: d.title, sections: [{ children }] }));
}

export async function toXlsx(d: ExportDoc): Promise<Buffer> {
  const wb = new ExcelJS.Workbook(); wb.creator = "CISO Command Center (synthetic demo)";
  const sum = wb.addWorksheet("Summary");
  sum.addRow([d.title]).font = { bold: true, size: 14 }; sum.addRow([d.subtitle]); sum.addRow([`Status: ${d.status}`]); sum.addRow([FOOT]); sum.addRow([]);
  for (const s of d.sections) { sum.addRow([s.title]).font = { bold: true }; for (const l of s.body.split("\n")) sum.addRow([l]); sum.addRow([]); }
  sum.getColumn(1).width = 120;
  for (const t of d.tables ?? []) {
    const ws = wb.addWorksheet(t.title.slice(0, 30).replace(/[\\/?*[\]:]/g, " "));
    ws.addRow(t.columns).font = { bold: true };
    // Prefix cells that look like formulas so spreadsheets treat them as text.
    t.rows.forEach((r) => ws.addRow(r.map((c) => (typeof c === "string" && /^[=+\-@]/.test(c) ? "'" + c : c))));
    t.columns.forEach((_, i) => (ws.getColumn(i + 1).width = 22));
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export async function toPptx(d: ExportDoc): Promise<Buffer> {
  const p = new PptxGenJS(); p.layout = "LAYOUT_WIDE"; p.title = d.title;
  const navy = "0B1020";
  const title = p.addSlide(); title.background = { color: navy };
  title.addText(d.title, { x: 0.6, y: 2.2, w: 12, h: 1, fontSize: 32, bold: true, color: "FFFFFF" });
  title.addText(`${d.subtitle}\nStatus: ${d.status}`, { x: 0.6, y: 3.3, w: 12, h: 1, fontSize: 14, color: "98A2B3" });
  title.addText(FOOT, { x: 0.6, y: 6.8, w: 12, h: 0.4, fontSize: 10, color: "A78BFA" });
  for (const s of d.sections) {
    const sl = p.addSlide();
    sl.addText(s.title, { x: 0.5, y: 0.3, w: 12.3, h: 0.7, fontSize: 24, bold: true, color: navy });
    sl.addText(s.body.split("\n").slice(0, 12).map((t) => ({ text: t, options: { bullet: true } })), { x: 0.6, y: 1.2, w: 12, h: 5.6, fontSize: 14, valign: "top", color: "1F2937" });
    sl.addText(FOOT, { x: 0.5, y: 7.0, w: 12, h: 0.3, fontSize: 8, color: "7C3AED" });
  }
  for (const t of d.tables ?? []) {
    const sl = p.addSlide();
    sl.addText(t.title, { x: 0.5, y: 0.3, w: 12.3, h: 0.7, fontSize: 22, bold: true, color: navy });
    sl.addTable([t.columns.map((c) => ({ text: c, options: { bold: true, fill: { color: "E5E7EB" } } })), ...t.rows.slice(0, 12).map((r) => r.map((c) => ({ text: String(c) })))], { x: 0.5, y: 1.1, w: 12.3, fontSize: 10 });
  }
  return (await p.write({ outputType: "nodebuffer" })) as Buffer;
}

export const MIME = { pdf: "application/pdf", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation" } as const;
export type Format = keyof typeof MIME;

export async function render(d: ExportDoc, f: Format): Promise<Uint8Array | Buffer> {
  return f === "pdf" ? toPdf(d) : f === "docx" ? toDocx(d) : f === "xlsx" ? toXlsx(d) : toPptx(d);
}
