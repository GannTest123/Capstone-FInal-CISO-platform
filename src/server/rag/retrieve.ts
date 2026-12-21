// Access-controlled retrieval. Two modes are kept so the evaluation can compare them:
//   "vector": cosine similarity only (baseline v1)
//   "hybrid": vector + Postgres full-text (RRF fusion) + exact section-reference boosting (v2, default)
import type { PrismaClient } from "@/generated/prisma/client";
import { embed, toPgVector, tokenize } from "./embed";

export type RetrievalMode = "vector" | "hybrid";
export interface RetrievedChunk {
  chunkId: string; documentId: string; documentTitle: string; sectionRef: string | null; heading: string | null;
  content: string; score: number; flagged: boolean; classification: string;
}
export interface AccessScope { classifications: string[]; departmentIds: string[] | "ALL" }
export interface RetrieveOpts { k?: number; mode?: RetrievalMode; scope: AccessScope; corpusOnly?: boolean; sectionPrefix?: string }

/** Parse explicit references like "Sec. 148", "Section 20 of the DPA", "Appendix 78", "App. 75". */
export function parseSectionRefs(q: string): string[] {
  const refs = new Set<string>();
  const dpa = /\b(dpa|data privacy act|ra\s*10173|republic act)\b/i.test(q);
  for (const m of q.matchAll(/\b(?:app(?:endix)?\.?)\s*(\d{1,3})\b/gi)) refs.add(`MORB App. ${Number(m[1])}`);
  for (const m of q.matchAll(/\b(?:sec(?:tion)?s?\.?)\s*(\d{1,3})\b/gi)) {
    const n = Number(m[1]);
    refs.add(dpa && n <= 45 ? `RA 10173 Sec. ${n}` : n >= 100 ? `MORB Sec. ${n}` : dpa ? `RA 10173 Sec. ${n}` : `MORB Sec. ${n}`);
  }
  return [...refs];
}

function scopeSql(scope: AccessScope) {
  return { classes: scope.classifications, depts: scope.departmentIds === "ALL" ? null : scope.departmentIds };
}

// Query focusing (v2): drop redaction placeholders and narrative noise, keep the
// information need, and expand a few regulatory synonyms. Added after the
// debugged failure in docs/evaluation/failure-case.md (PII-masked query retrieved DPA Sec. 7).
const SYNONYMS: [RegExp, string][] = [
  [/\bbreach(es)?\b/i, "security breach notification notify affected data subjects unauthorized acquisition"],
  [/\b(hack|hacked|compromise[d]?)\b/i, "unauthorized access cyber-related incident"],
  [/\boutsourc\w*|\bvendor|\bservice provider/i, "outsourcing service provider contract"],
  [/\bmfa\b|multi-factor|two-factor/i, "multi-factor authentication"],
  [/\bincident/i, "incident reporting notification"],
  // v3 (retrieval, run v6): penalty questions were pulled to the notification duty (Sec. 20) by the breach synonym (R22 regression).
  [/\b(penalt\w*|punish\w*|imprison\w*|fines?|conceal\w*)\b/i, "penalties imprisonment fine punishable concealment"],
];
/** The information need without redaction placeholders or narrative (used by the answerability gate). */
export function coreQuestion(q: string): string {
  const s = q.replace(/\[[A-Z_]+_REDACTED\]/g, " ").replace(/\s+/g, " ").trim();
  const sentences = s.split(/(?<=[.!?])\s+/);
  const asks = sentences.filter((x) => /\?$|^(what|which|how|when|who|does|do|is|are|should|must|can)\b/i.test(x.trim()));
  return asks.length ? asks.join(" ") : s;
}

export function focusQuery(q: string): string {
  let s = q.replace(/\[[A-Z_]+_REDACTED\]/g, " ").replace(/\s+/g, " ").trim();
  const sentences = s.split(/(?<=[.!?])\s+/);
  const asks = sentences.filter((x) => /\?$|^(what|which|how|when|who|does|do|is|are|should|must|can)\b/i.test(x.trim()));
  if (asks.length && asks.length < sentences.length) s = asks.join(" ") + " " + sentences.filter((x) => !asks.includes(x)).join(" ").split(" ").filter((w) => /breach|incident|outsourc|vendor|hack|fraud|privacy|personal/i.test(w)).join(" ");
  const penalty = SYNONYMS[SYNONYMS.length - 1][0].test(q);
  // A penalty question about a breach needs the penalty provisions, not the notification duty.
  const extra = SYNONYMS.filter(([re], i) => re.test(q) && !(penalty && i === 0)).map(([, v]) => v);
  return [s, ...extra].join(" ").trim();
}

type Row = { id: string; documentId: string; title: string; sectionRef: string | null; heading: string | null; content: string; flagged: boolean; classification: string; score: number };

export async function retrieve(db: PrismaClient, query: string, opts: RetrieveOpts): Promise<RetrievedChunk[]> {
  const k = opts.k ?? 6;
  const mode = opts.mode ?? "hybrid";
  const { classes, depts } = scopeSql(opts.scope);
  const corpusOnly = !!opts.corpusOnly;
  const prefix = opts.sectionPrefix ? opts.sectionPrefix + "%" : null;
  if (mode === "hybrid") query = focusQuery(query);
  const [qv] = await embed([query], { isQuery: true });
  const vec = toPgVector(qv);
  const pool = mode === "vector" ? k : Math.max(30, k * 5);

  // Access control is enforced inside SQL so unauthorised chunks never leave the database.
  const vectorRows = await db.$queryRaw<Row[]>`
    SELECT c.id, c."documentId", d.title, c."sectionRef", c.heading, c.content, c.flagged, d.classification,
           1 - (c.embedding <=> ${vec}::vector) AS score
    FROM "DocumentChunk" c JOIN "Document" d ON d.id = c."documentId"
    WHERE d.classification = ANY(${classes}) AND (${depts}::text[] IS NULL OR d."departmentId" IS NULL OR d."departmentId" = ANY(${depts}::text[]))
      AND (${corpusOnly} = false OR d.source = 'CORPUS') AND (${prefix}::text IS NULL OR c."sectionRef" LIKE ${prefix})
      AND (d."expiresAt" IS NULL OR d."expiresAt" > now())
    ORDER BY c.embedding <=> ${vec}::vector LIMIT ${pool}`;

  if (mode === "vector") return vectorRows.slice(0, k).map(toChunk);

  const terms = [...new Set(tokenize(query))].filter((t) => /^[a-z0-9]+$/.test(t)).slice(0, 24);
  const tsq = terms.length ? terms.map((t) => `${t}:*`).join(" | ") : "";
  const textRows = tsq ? await db.$queryRaw<Row[]>`
    SELECT c.id, c."documentId", d.title, c."sectionRef", c.heading, c.content, c.flagged, d.classification,
           ts_rank_cd(c.tsv, to_tsquery('english', ${tsq})) AS score
    FROM "DocumentChunk" c JOIN "Document" d ON d.id = c."documentId"
    WHERE c.tsv @@ to_tsquery('english', ${tsq})
      AND d.classification = ANY(${classes}) AND (${depts}::text[] IS NULL OR d."departmentId" IS NULL OR d."departmentId" = ANY(${depts}::text[]))
      AND (${corpusOnly} = false OR d.source = 'CORPUS') AND (${prefix}::text IS NULL OR c."sectionRef" LIKE ${prefix})
      AND (d."expiresAt" IS NULL OR d."expiresAt" > now())
    ORDER BY score DESC LIMIT ${pool}` : [];

  // Reciprocal rank fusion.
  const fused = new Map<string, { row: Row; score: number }>();
  const add = (rows: Row[], w: number) => rows.forEach((r, i) => {
    const e = fused.get(r.id) ?? { row: r, score: 0 };
    e.score += w / (60 + i + 1);
    fused.set(r.id, e);
  });
  add(vectorRows, 1);
  add(textRows, 1);

  // Exact section-reference boost: if the user names a section, its chunks rank first.
  const refs = parseSectionRefs(query);
  if (refs.length) {
    const exact = await db.$queryRaw<Row[]>`
      SELECT c.id, c."documentId", d.title, c."sectionRef", c.heading, c.content, c.flagged, d.classification, 0::float AS score
      FROM "DocumentChunk" c JOIN "Document" d ON d.id = c."documentId"
      WHERE c."sectionRef" = ANY(${refs}) AND d.classification = ANY(${classes})
        AND (${depts}::text[] IS NULL OR d."departmentId" IS NULL OR d."departmentId" = ANY(${depts}::text[]))
      ORDER BY c.embedding <=> ${vec}::vector LIMIT ${k}`;
    exact.forEach((r, i) => {
      const e = fused.get(r.id) ?? { row: r, score: 0 };
      e.score += 0.05 - i * 0.001;
      fused.set(r.id, e);
    });
  }
  return [...fused.values()].sort((a, b) => b.score - a.score).slice(0, k).map((e) => toChunk({ ...e.row, score: e.score }));
}

function toChunk(r: Row): RetrievedChunk {
  return { chunkId: r.id, documentId: r.documentId, documentTitle: r.title, sectionRef: r.sectionRef, heading: r.heading, content: r.content, score: Number(r.score), flagged: r.flagged, classification: r.classification };
}

export async function getSection(db: PrismaClient, sectionRef: string, scope: AccessScope, limit = 8) {
  const { classes, depts } = scopeSql(scope);
  const rows = await db.$queryRaw<Row[]>`
    SELECT c.id, c."documentId", d.title, c."sectionRef", c.heading, c.content, c.flagged, d.classification, 1::float AS score
    FROM "DocumentChunk" c JOIN "Document" d ON d.id = c."documentId"
    WHERE c."sectionRef" = ${sectionRef} AND d.classification = ANY(${classes})
      AND (${depts}::text[] IS NULL OR d."departmentId" IS NULL OR d."departmentId" = ANY(${depts}::text[]))
    ORDER BY c.ordinal LIMIT ${limit}`;
  return rows.map(toChunk);
}
