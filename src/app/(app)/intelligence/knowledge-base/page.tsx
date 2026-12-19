import { requirePage } from "@/server/guard";
import { prisma } from "@/server/db";
import { Card, PageHeader, Stat, StatGrid, Badge, Notice, input, label, btnPrimary } from "@/components/ui/primitives";
import { DataTable } from "@/components/ui/data-table";
import { ActionForm } from "@/components/ui/action-form";
import { uploadDocument } from "@/app/actions/kb";
import { MAX_UPLOAD_MB } from "@/server/rag/ingest";
import { retrieve, getSection, type RetrievedChunk } from "@/server/rag/retrieve";
import { accessScope } from "@/server/ai/tools";
import { allowedClassifications, can } from "@/lib/rbac";
import { Prisma } from "@/generated/prisma/client";

export default async function KnowledgeBase({ searchParams }: PageProps<"/intelligence/knowledge-base">) {
  const user = await requirePage("kb:read");
  const sp = await searchParams;
  const scope = accessScope(user);
  const classes = allowedClassifications(user);
  const deptFilter: Prisma.DocumentWhereInput = scope.departmentIds === "ALL" ? {} : { OR: [{ departmentId: null }, { departmentId: { in: scope.departmentIds } }] };
  const docs = await prisma.document.findMany({ where: { classification: { in: classes }, ...deptFilter }, include: { department: true, owner: true, _count: { select: { chunks: true } } }, orderBy: [{ source: "asc" }, { title: "asc" }] });
  const hidden = await prisma.document.count({ where: { NOT: { id: { in: docs.map((d) => d.id) } } } });
  const flagged = await prisma.documentChunk.count({ where: { flagged: true, documentId: { in: docs.map((d) => d.id) } } });
  const q = typeof sp.q === "string" ? sp.q.slice(0, 300) : "";
  const ref = typeof sp.ref === "string" ? sp.ref.slice(0, 80) : "";
  let results: RetrievedChunk[] = [];
  if (ref) { const base = ref.replace(/\s*\(.*$/, "").replace(/\s*§.*$/, ""); results = await getSection(prisma, base, scope, 12); if (!results.length) results = await retrieve(prisma, ref, { scope, k: 6, mode: "hybrid" }); }
  else if (q) results = await retrieve(prisma, q, { scope, k: 8, mode: "hybrid" });
  const now = new Date();
  return (
    <div className="space-y-3">
      <PageHeader title="Knowledge Base" description="Indexed documents with hybrid search (vector + keyword). Retrieval enforces your classification and department permissions." />
      <StatGrid>
        <Stat label="Documents you can access" value={docs.length} />
        <Stat label="Chunks indexed" value={docs.reduce((s, d) => s + d._count.chunks, 0).toLocaleString()} />
        <Stat label="Hidden by permissions" value={hidden} sub={`you can read: ${classes.join(", ")}`} />
        <Stat label="Flagged chunks" value={flagged} tone={flagged ? "warn" : undefined} sub="instruction-like text, treated as untrusted" />
        <Stat label="Expired documents" value={docs.filter((d) => d.expiresAt && d.expiresAt < now).length} />
        <Stat label="Citable regulatory sources" value={docs.filter((d) => d.source === "CORPUS").length} sub="BSP MORB 2023 + RA 10173" />
      </StatGrid>
      <Card title="Search">
        <form className="flex gap-2" action="/intelligence/knowledge-base">
          <input name="q" defaultValue={q} placeholder="e.g. information security risk assessment, breach notification, outsourcing" className={input} aria-label="Search the knowledge base" />
          <button className={btnPrimary}>Search</button>
        </form>
        {(q || ref) && (
          <div className="mt-3 space-y-2">
            <p className="text-[11px] text-muted">{results.length} passages for {ref ? `section ${ref}` : `“${q}”`} (retrieved text is untrusted content; it never changes agent instructions)</p>
            {results.length === 0 && <p className="text-[12px] text-muted">No accessible passages. If evidence is insufficient, agents answer UNKNOWN.</p>}
            {results.map((r) => (
              <div key={r.chunkId} className="rounded border p-2 text-[12px]">
                <div className="mb-1 flex flex-wrap items-center gap-2"><span className="rounded bg-ai/10 px-1 font-mono text-[10.5px] text-ai">{r.sectionRef ?? "no section"}</span><span className="font-medium">{r.heading}</span><span className="text-muted">{r.documentTitle}</span><Badge value={r.classification} />{r.flagged && <Badge value="FLAGGED" title="Contains instruction-like text" />}<span className="ml-auto tabular text-[10.5px] text-muted">score {r.score.toFixed(3)}</span></div>
                <p className="whitespace-pre-line text-muted">{r.content.slice(0, 900)}{r.content.length > 900 ? "…" : ""}</p>
              </div>
            ))}
          </div>
        )}
      </Card>
      <Card title="Documents">
        <DataTable exportName="documents" rows={docs.map((d) => ({ title: d.title, source: d.source, prefix: d.citationPrefix, version: d.version, classification: d.classification, dept: d.department?.code ?? "all", owner: d.owner?.name ?? null, chunks: d._count.chunks, size: Math.round(d.sizeBytes / 1024), expires: d.expiresAt?.toISOString() ?? null, sha: d.sha256.slice(0, 12) }))}
          columns={[{ key: "title", label: "Title" }, { key: "source", label: "Source", type: "badge", filter: true }, { key: "prefix", label: "Citation prefix" }, { key: "version", label: "Ver", type: "number" }, { key: "classification", label: "Class.", type: "badge", filter: true }, { key: "dept", label: "Dept", filter: true }, { key: "owner", label: "Owner" }, { key: "chunks", label: "Chunks", type: "number" }, { key: "size", label: "KB", type: "number" }, { key: "expires", label: "Expires", type: "date" }, { key: "sha", label: "SHA-256", type: "mono" }]} />
      </Card>
      {can(user, "kb:upload") ? (
        <Card title="Upload a document" subtitle={`PDF, DOCX, XLSX, CSV, Markdown, text or JSON up to ${MAX_UPLOAD_MB} MB. Duplicate content is detected by SHA-256; same title creates a new version.`}>
          <ActionForm action={uploadDocument} submit="Upload and index">
            <div className="grid gap-2 md:grid-cols-4">
              <div className="md:col-span-2"><label className={label} htmlFor="title">Title</label><input id="title" name="title" required minLength={3} className={input} /></div>
              <div><label className={label} htmlFor="classification">Classification</label><select id="classification" name="classification" className={input}>{classes.map((c) => <option key={c}>{c}</option>)}</select></div>
              <div><label className={label} htmlFor="expiresAt">Evidence expiry (optional)</label><input id="expiresAt" name="expiresAt" type="date" className={input} /></div>
            </div>
            <input name="file" type="file" required accept=".pdf,.docx,.xlsx,.csv,.md,.txt,.json" className={input} aria-label="File" />
          </ActionForm>
        </Card>
      ) : <Notice>Your role can search but not upload documents.</Notice>}
      <Notice>Copyrighted certification manuals (ISACA, ISC2) and licensed standards are not indexed in this environment. Integration adapters (Jira, Confluence, SharePoint, GitHub, AWS, SIEM) run in mock mode: see Integrations.</Notice>
    </div>
  );
}
