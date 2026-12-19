// Indexes the public citable corpus (BSP MORB 2023 excerpts + RA 10173).
// Usage: npm run ingest            (CORPUS_DIR defaults to ./corpus)
import "dotenv/config";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { prisma } from "../src/server/db";
import { extractText, ingestText } from "../src/server/rag/ingest";

const DIR = process.env.CORPUS_DIR ?? path.join(process.cwd(), "corpus");
const MANIFEST = [
  { file: "morb-2023-part1-04-risk-management.pdf", title: "BSP MORB 2023 — Part I Ch. 4 Risk Management (Secs. 141-156)", profile: "morb-part" as const, prefix: "MORB" },
  ...["074", "075", "076", "077", "078", "079", "103", "113"].map((n) => ({ file: `morb-2023-app-${n}.pdf`, title: `BSP MORB 2023 — Appendix ${Number(n)}`, profile: "morb-app" as const, prefix: "MORB", appendix: String(Number(n)) })),
  { file: "ra-10173-data-privacy-act-2012.pdf", title: "Republic Act No. 10173 — Data Privacy Act of 2012", profile: "dpa" as const, prefix: "RA 10173" },
];

async function main() {
  if (process.argv.includes("--reset")) await prisma.document.deleteMany({ where: { source: "CORPUS" } });
  for (const m of MANIFEST) {
    const buf = await readFile(path.join(DIR, m.file));
    const text = await extractText(buf, "application/pdf");
    const r = await ingestText(prisma, text, buf, { title: m.title, source: "CORPUS", mime: "application/pdf", classification: "PUBLIC", citationPrefix: m.prefix, profile: m.profile, appendix: "appendix" in m ? m.appendix : undefined });
    console.log(`${r.duplicate ? "skip (already indexed)" : "indexed"}  ${m.title}  chunks=${r.chunks} flagged=${r.flagged}`);
  }
  const n = await prisma.documentChunk.count();
  console.log(`Total chunks: ${n}`);
}
main().finally(() => prisma.$disconnect());
