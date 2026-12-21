import { requirePage } from "@/server/guard";
import { prisma } from "@/server/db";
import { Card, PageHeader, Stat, StatGrid, Notice, input, label } from "@/components/ui/primitives";
import { DataTable } from "@/components/ui/data-table";
import { Tabs } from "@/components/ui/tabs";
import { ActionForm } from "@/components/ui/action-form";
import { updateObligation } from "@/app/actions/governance";
import { can } from "@/lib/rbac";

export default async function Compliance({ searchParams }: PageProps<"/governance/compliance">) {
  const user = await requirePage("compliance:read");
  const sp = await searchParams;
  const tab = typeof sp.tab === "string" ? sp.tab : "obligations";
  const now = new Date();
  const [obl, fws, controls, evidence, assessments] = await Promise.all([
    prisma.regulatoryObligation.findMany({ orderBy: { code: "asc" } }),
    prisma.framework.findMany({ orderBy: [{ category: "asc" }, { code: "asc" }], include: { _count: { select: { requirements: true } } } }),
    prisma.securityControl.findMany({ include: { mappings: { include: { requirement: { include: { framework: true } } } }, implementations: true, assessments: { orderBy: { assessedAt: "desc" }, take: 1 } }, orderBy: { code: "asc" } }),
    prisma.evidence.findMany({ orderBy: { collectedAt: "desc" } }),
    prisma.controlAssessment.findMany({ include: { control: true, evidence: true }, orderBy: { assessedAt: "desc" } }),
  ]);
  const src = typeof sp.source === "string" ? sp.source : null;
  const oblRows = obl.filter((o) => !src || o.source === src);
  return (
    <div className="space-y-3">
      <PageHeader title="Regulatory Compliance" description="Regulatory obligations, framework library, control library with multi-framework mappings, evidence and control testing" />
      <StatGrid>
        <Stat label="Obligations compliant" value={`${obl.filter((o) => o.status === "COMPLIANT").length}/${obl.length}`} />
        <Stat label="Evidence missing/expired" value={obl.filter((o) => o.evidenceStatus !== "AVAILABLE").length} tone="warn" />
        <Stat label="Frameworks catalogued" value={fws.length} sub={`${fws.filter((f) => f.inCorpus).length} with indexed text`} />
        <Stat label="Controls" value={controls.length} sub={`${controls.reduce((s, c) => s + c.mappings.length, 0)} framework mappings`} />
        <Stat label="Evidence expired" value={evidence.filter((e) => e.expiresAt && e.expiresAt < now).length} tone="bad" />
        <Stat label="Failed / no-evidence tests" value={assessments.filter((a) => ["FAIL", "NO_EVIDENCE"].includes(a.result)).length} tone="warn" />
      </StatGrid>
      <Tabs base="/governance/compliance" active={tab} tabs={[["obligations", "Regulatory obligations"], ["frameworks", "Framework library"], ["controls", "Control library"], ["evidence", "Evidence repository"], ["testing", "Control testing"]]} />
      {tab === "obligations" && (
        <>
          <Card title={`Obligations${src ? ` · ${src}` : ""}`} subtitle="Citations point at the public BSP MORB 2023 and RA 10173 text indexed in the knowledge base">
            <DataTable exportName="obligations" rows={oblRows.map((o) => ({ ...o, lastAssessedAt: o.lastAssessedAt?.toISOString() ?? null }))} columns={[{ key: "code", label: "ID", type: "mono" }, { key: "title", label: "Obligation" }, { key: "source", label: "Source", filter: true }, { key: "citation", label: "Citation" }, { key: "ownerName", label: "Owner" }, { key: "status", label: "Status", type: "badge", filter: true }, { key: "evidenceStatus", label: "Evidence", type: "badge", filter: true }, { key: "lastAssessedAt", label: "Assessed", type: "date" }]} />
          </Card>
          {can(user, "compliance:write") && (
            <Card title="Record an assessment" subtitle="An obligation cannot be marked compliant without available evidence">
              <ActionForm action={updateObligation} submit="Save assessment">
                <div className="grid gap-2 md:grid-cols-3">
                  <div><label className={label} htmlFor="code">Obligation</label><select id="code" name="code" className={input}>{obl.map((o) => <option key={o.code} value={o.code}>{o.code} · {o.title}</option>)}</select></div>
                  <div><label className={label} htmlFor="status">Status</label><select id="status" name="status" className={input}>{["COMPLIANT", "PARTIAL", "NON_COMPLIANT", "NOT_ASSESSED"].map((s) => <option key={s}>{s}</option>)}</select></div>
                  <div><label className={label} htmlFor="evidenceStatus">Evidence</label><select id="evidenceStatus" name="evidenceStatus" className={input}>{["AVAILABLE", "MISSING", "EXPIRED"].map((s) => <option key={s}>{s}</option>)}</select></div>
                </div>
              </ActionForm>
            </Card>
          )}
        </>
      )}
      {tab === "frameworks" && (
        <Card title="Framework library" subtitle="Metadata only for licensed/proprietary frameworks. Only public BSP MORB 2023 and RA 10173 text is indexed for citation.">
          <Notice tone="warn">Proprietary content (ISO, ISACA, ISC2, PCI DSS and others) is not reproduced. Administrators can import authorised documents through the Knowledge Base.</Notice>
          <div className="mt-2"><DataTable exportName="frameworks" rows={fws.map((f) => ({ code: f.code, name: f.name, version: f.version, category: f.category, jurisdiction: f.jurisdiction, licence: f.licence, indexed: f.inCorpus, requirements: f._count.requirements, effective: f.effectiveDate?.toISOString() ?? null, review: f.reviewDate?.toISOString() ?? null, note: f.sourceNote }))}
            columns={[{ key: "code", label: "Code", type: "mono" }, { key: "name", label: "Framework" }, { key: "version", label: "Version" }, { key: "category", label: "Category", filter: true }, { key: "jurisdiction", label: "Jurisdiction", filter: true }, { key: "licence", label: "Licence", type: "badge", filter: true }, { key: "indexed", label: "Text indexed", type: "bool" }, { key: "requirements", label: "Reqs", type: "number" }, { key: "effective", label: "Effective", type: "date" }, { key: "review", label: "Review", type: "date" }]} /></div>
        </Card>
      )}
      {tab === "controls" && (
        <Card title="Control library" subtitle="One control maps to many framework requirements, so one assessment covers several frameworks">
          <DataTable exportName="controls" rows={controls.map((c) => ({ code: c.code, name: c.name, domain: c.domain, mappings: c.mappings.map((m) => `${m.requirement.framework.code} ${m.requirement.ref}`), frameworks: new Set(c.mappings.map((m) => m.requirement.framework.code)).size, implemented: c.implementations.filter((i) => i.status === "IMPLEMENTED").length, effective: c.implementations.filter((i) => i.effectiveness === "EFFECTIVE").length, lastTest: c.assessments[0]?.result ?? null }))}
            columns={[{ key: "code", label: "Control", type: "mono" }, { key: "name", label: "Name" }, { key: "domain", label: "Domain", filter: true }, { key: "mappings", label: "Mapped requirements", type: "list" }, { key: "frameworks", label: "Frameworks", type: "number" }, { key: "implemented", label: "Implementations", type: "number" }, { key: "effective", label: "Effective", type: "number" }, { key: "lastTest", label: "Last test", type: "badge" }]} />
        </Card>
      )}
      {tab === "evidence" && (
        <Card title="Evidence repository">
          <DataTable exportName="evidence" rows={evidence.map((e) => ({ code: e.code, title: e.title, kind: e.kind, dept: e.departmentCode, collected: e.collectedAt.toISOString(), expires: e.expiresAt?.toISOString() ?? null, state: e.expiresAt && e.expiresAt < now ? "EXPIRED" : e.verified ? "VERIFIED" : "UNVERIFIED" }))}
            columns={[{ key: "code", label: "ID", type: "mono" }, { key: "title", label: "Evidence" }, { key: "kind", label: "Kind", filter: true }, { key: "dept", label: "Dept", filter: true }, { key: "collected", label: "Collected", type: "date" }, { key: "expires", label: "Expires", type: "date" }, { key: "state", label: "State", type: "badge", filter: true }]} />
        </Card>
      )}
      {tab === "testing" && (
        <Card title="Control testing">
          <DataTable exportName="control-tests" rows={assessments.map((a) => ({ control: `${a.control.code} · ${a.control.name}`, date: a.assessedAt.toISOString(), result: a.result, assessor: a.assessor, evidence: a.evidence?.code ?? null, notes: a.notes }))}
            columns={[{ key: "control", label: "Control" }, { key: "date", label: "Tested", type: "date" }, { key: "result", label: "Result", type: "badge", filter: true }, { key: "assessor", label: "Assessor" }, { key: "evidence", label: "Evidence", type: "mono" }, { key: "notes", label: "Notes" }]} />
        </Card>
      )}
    </div>
  );
}
