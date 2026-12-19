"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/server/db";
import { requireUser, audit } from "@/server/guard";
import { rateLimit } from "@/server/ratelimit";
import { extractText, ingestText, ALLOWED_MIME, MAX_UPLOAD_BYTES, MAX_UPLOAD_MB } from "@/server/rag/ingest";
import { allowedClassifications } from "@/lib/rbac";

const EXT_MIME: Record<string, string> = { pdf: "application/pdf", txt: "text/plain", md: "text/markdown", csv: "text/csv", json: "application/json", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" };

export async function uploadDocument(_p: unknown, form: FormData) {
  const user = await requireUser("kb:upload");
  const rl = await rateLimit(`upload:${user.id}`, 10, 60_000);
  if (!rl.ok) return { error: "Too many uploads; wait a minute" };
  const file = form.get("file");
  const meta = z.object({ title: z.string().trim().min(3).max(200), classification: z.enum(["PUBLIC", "INTERNAL", "CONFIDENTIAL", "RESTRICTED"]), expiresAt: z.string().optional() }).safeParse(Object.fromEntries([...form.entries()].filter(([k]) => k !== "file")));
  if (!meta.success) return { error: "Title (3+ chars) and classification are required" };
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a file" };
  if (file.size > MAX_UPLOAD_BYTES) return { error: `File larger than ${MAX_UPLOAD_MB} MB` };
  if (!allowedClassifications(user).includes(meta.data.classification)) return { error: `You cannot classify documents as ${meta.data.classification}` };
  // Type is decided by extension allow-list, then content checks in extractText (e.g. PDF magic bytes); browser MIME is not trusted.
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const mime = EXT_MIME[ext];
  if (!mime || !ALLOWED_MIME[mime]) return { error: "Allowed types: PDF, DOCX, XLSX, CSV, Markdown, text, JSON" };
  try {
    const buf = Buffer.from(await file.arrayBuffer());
    const text = await extractText(buf, mime);
    const r = await ingestText(prisma, text, buf, { title: meta.data.title, source: "UPLOAD", mime, classification: meta.data.classification, departmentId: user.departmentId, ownerId: user.id, expiresAt: meta.data.expiresAt ? new Date(meta.data.expiresAt) : null });
    await audit(user.id, "kb.upload", "Document", r.document.id, { title: meta.data.title, duplicate: r.duplicate, chunks: r.chunks, flagged: r.flagged });
    revalidatePath("/intelligence/knowledge-base");
    if (r.duplicate) return { ok: true, message: `Duplicate: identical content already indexed as "${r.document.title}" (v${r.document.version})` };
    return { ok: true, message: `Indexed ${r.chunks} chunks as v${r.document.version}${r.flagged ? `; ${r.flagged} chunks flagged for instruction-like text (treated as untrusted)` : ""}` };
  } catch (e) {
    return { error: `Could not index: ${(e as Error).message.slice(0, 200)}` };
  }
}
