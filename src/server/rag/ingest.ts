// Document ingestion: text extraction, de-duplication, chunking, embedding,
// prompt-injection flagging and versioning.
import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { writeFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { PrismaClient } from "@/generated/prisma/client";
import { chunkText, looksLikeInjection, type ChunkProfile } from "./chunk";
import { embed, toPgVector } from "./embed";
import { pdfTextJs } from "./pdf";

const run = promisify(execFile);
// Vercel rejects request bodies above 4.5 MB.
export const MAX_UPLOAD_MB = process.env.VERCEL ? 4 : 15;
export const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024;
export const ALLOWED_MIME: Record<string, string> = {
  "application/pdf": "pdf", "text/plain": "txt", "text/markdown": "md", "text/csv": "csv", "application/json": "json",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
};

/** Extract plain text. PDFs use poppler's pdftotext in a temp dir with a timeout, or a JavaScript reader where poppler is not installed; DOCX/XLSX use pure-JS readers. */
export async function extractText(buf: Buffer, mime: string): Promise<string> {
  const kind = ALLOWED_MIME[mime];
  if (!kind) throw new Error(`Unsupported file type: ${mime}`);
  if (buf.length > MAX_UPLOAD_BYTES) throw new Error(`File exceeds ${MAX_UPLOAD_MB} MB limit`);
  if (kind === "pdf") {
    if (buf.subarray(0, 5).toString() !== "%PDF-") throw new Error("File content is not a PDF");
    const dir = await mkdtemp(path.join(tmpdir(), "kb-"));
    try {
      const f = path.join(dir, "in.pdf");
      await writeFile(f, buf);
      const { stdout } = await run("pdftotext", ["-layout", "-enc", "UTF-8", f, "-"], { timeout: 60_000, maxBuffer: 64 * 1024 * 1024 });
      return stdout;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
      return await pdfTextJs(buf);
    } finally { await rm(dir, { recursive: true, force: true }); }
  }
  if (kind === "docx") {
    const { default: JSZip } = await import("jszip");
    const zip = await JSZip.loadAsync(buf);
    const xml = (await zip.file("word/document.xml")?.async("string")) ?? "";
    return xml.replace(/<\/w:p>/g, "\n\n").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
  }
  if (kind === "xlsx") {
    const ExcelJS = (await import("exceljs")).default;
    const wb = new ExcelJS.Workbook();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await wb.xlsx.load(buf as any);
    const lines: string[] = [];
    wb.eachSheet((ws) => { lines.push(`# ${ws.name}`); ws.eachRow((r) => lines.push((r.values as unknown[]).slice(1).map((v) => String(v ?? "")).join(" | "))); lines.push(""); });
    return lines.join("\n");
  }
  if (kind === "json") return JSON.stringify(JSON.parse(buf.toString("utf8")), null, 2);
  return buf.toString("utf8");
}

export interface IngestMeta {
  title: string; source: "UPLOAD" | "CORPUS" | "INTEGRATION"; mime: string; classification: string;
  departmentId?: string | null; ownerId?: string | null; citationPrefix?: string; profile?: ChunkProfile; appendix?: string; expiresAt?: Date | null;
}

export async function ingestText(db: PrismaClient, text: string, raw: Buffer, meta: IngestMeta) {
  const sha256 = createHash("sha256").update(raw).digest("hex");
  const dup = await db.document.findUnique({ where: { sha256 } });
  if (dup) return { document: dup, duplicate: true, chunks: 0, flagged: 0 };

  const prior = await db.document.findFirst({ where: { title: meta.title, source: meta.source }, orderBy: { version: "desc" } });
  const chunks = chunkText(text, meta.profile ?? "generic", { prefix: meta.citationPrefix, appendix: meta.appendix });
  if (!chunks.length) throw new Error("No extractable text found in document");

  const doc = await db.document.create({ data: {
    title: meta.title, source: meta.source, citationPrefix: meta.citationPrefix ?? null, version: (prior?.version ?? 0) + 1,
    classification: meta.classification, departmentId: meta.departmentId ?? null, ownerId: meta.ownerId ?? null, mime: meta.mime,
    sha256, sizeBytes: raw.length, expiresAt: meta.expiresAt ?? null,
  } });

  const vectors = await embed(chunks.map((c) => `${c.sectionRef ?? ""} ${c.heading ?? ""}\n${c.content}`));
  let flagged = 0;
  for (let i = 0; i < chunks.length; i++) {
    const c = chunks[i];
    const isFlagged = looksLikeInjection(c.content);
    if (isFlagged) flagged++;
    const id = `chk_${doc.id.slice(-8)}_${String(i).padStart(4, "0")}`;
    await db.$executeRaw`INSERT INTO "DocumentChunk" (id, "documentId", ordinal, "sectionRef", heading, content, tokens, flagged, embedding)
      VALUES (${id}, ${doc.id}, ${c.ordinal}, ${c.sectionRef}, ${c.heading}, ${c.content}, ${c.tokens}, ${isFlagged}, ${toPgVector(vectors[i])}::vector)`;
  }
  return { document: doc, duplicate: false, chunks: chunks.length, flagged };
}
