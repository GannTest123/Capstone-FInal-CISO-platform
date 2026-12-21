import Link from "next/link";
import { requirePage } from "@/server/guard";
import { prisma } from "@/server/db";
import { Card, PageHeader, input, label } from "@/components/ui/primitives";
import { ActionForm } from "@/components/ui/action-form";
import { ArchDiagram, type ArchNode } from "@/components/arch/diagram";
import { createTask } from "@/app/actions/findings";
import { can } from "@/lib/rbac";
import { cn, fmtDateTime, daysFromNow } from "@/lib/utils";

const ZONE = (a: { assetType: string; internetFacing: boolean }) => a.assetType === "DATABASE" ? "Data tier" : a.assetType === "AWS_ACCOUNT" ? "Cloud accounts" : a.assetType === "AI_WORKLOAD" ? "AI workloads" : a.assetType === "INFRASTRUCTURE" ? "Infrastructure" : a.internetFacing ? "Internet / edge" : "Application tier";
const STANDARDS: Record<string, string[]> = { API: ["OWASP API Security Top 10 (reference)", "MORB App. 75 (IT risk)"], APPLICATION: ["OWASP ASVS (reference)", "MORB App. 75"], DATABASE: ["RA 10173 Sec. 20 (security of personal information)", "MORB App. 75"], AWS_ACCOUNT: ["AWS Security Reference Architecture (reference)", "MORB App. 75"], AI_WORKLOAD: ["NIST AI RMF (reference)", "OWASP LLM Top 10 (reference)"], INFRASTRUCTURE: ["CIS Benchmarks (reference)", "MORB App. 75"] };
const RANK = ["RED", "BLUE", "AMBER", "GREEN", "GRAY"];

export default async function Architecture({ searchParams }: PageProps<"/engineering/architecture">) {
  const user = await requirePage("architecture:read");
  const sp = await searchParams;
  const services = await prisma.businessService.findMany({ orderBy: [{ criticality: "desc" }, { name: "asc" }] });
  const svc = services.find((s) => s.code === sp.service) ?? services[0];
  const overlay = typeof sp.overlay === "string" ? sp.overlay : "worst";
  const caps = await prisma.securityCapability.findMany({ orderBy: { ordinal: "asc" } });
  const assets = await prisma.asset.findMany({ where: { businessServiceId: svc.id }, include: { coverage: { include: { capability: true, product: true } }, findingLinks: { include: { finding: true } }, dependsOn: true, dependents: true }, orderBy: [{ criticality: "desc" }] });
  // Keep the diagram readable: components with dependencies first, then the most critical, max 24.
  const picked = [...assets.filter((a) => a.dependsOn.length || a.dependents.length), ...assets.filter((a) => !a.dependsOn.length && !a.dependents.length)].slice(0, 24);
  const nodes: ArchNode[] = picked.map((a) => {
    const controls = caps.map((c) => { const cell = a.coverage.find((x) => x.capabilityId === c.id); return { capability: c.name, status: cell?.status ?? "BLUE", product: cell?.product?.name ?? null }; });
    return { id: a.id, code: a.code, name: a.name, type: a.assetType, zone: ZONE(a), criticality: a.criticality, internet: a.internetFacing, owner: a.ownerName,
      worst: controls.map((c) => c.status).sort((x, y) => RANK.indexOf(x) - RANK.indexOf(y))[0] ?? "GRAY",
      controls, findings: a.findingLinks.filter((l) => ["OPEN", "IN_PROGRESS"].includes(l.finding.status)).map((l) => ({ code: l.finding.code, title: l.finding.title, severity: l.finding.severity })),
      monitoring: a.coverage.find((x) => x.capability.key === "MONITORING")?.status ?? "BLUE", tools: [...new Set(a.coverage.map((x) => x.product?.name).filter(Boolean) as string[])], standards: STANDARDS[a.assetType] ?? [] };
  });
  const edges = picked.flatMap((a) => a.dependsOn.map((d) => ({ from: d.fromId, to: d.toId, kind: d.kind })));
  const reviews = await prisma.auditLog.findMany({ where: { OR: [{ action: "task.create", detail: { path: ["source"], equals: svc.code } }, { entityType: "Architecture", entityId: svc.code }] }, include: { actor: true }, orderBy: { createdAt: "desc" }, take: 10 });
  const q = encodeURIComponent(`Review the security architecture of ${svc.name} (${svc.code}) against approved reference architectures: trust boundaries, missing controls, monitoring gaps and findings. Cite records.`);
  return (
    <div className="space-y-3">
      <PageHeader title="Security Architecture" description="Business service architectures with trust boundaries and security control overlays (built from asset dependencies in the inventory)"
        actions={<Link href={`/intelligence/agents/ARCHITECTURE?q=${q}`} className="rounded border border-ai/40 px-2 py-1 text-[13px] text-ai hover:bg-ai/10">AI-assisted architecture review</Link>} />
      <div className="flex flex-wrap items-center gap-1 text-[13px]">
        {services.map((s) => <Link key={s.code} href={`?service=${s.code}&overlay=${overlay}`} className={cn("rounded border px-2 py-0.5", s.code === svc.code ? "border-accent bg-accent/10 font-medium" : "text-muted hover:text-fg")}>{s.name}</Link>)}
      </div>
      <div className="flex flex-wrap items-center gap-1 text-[12px]">
        <span className="text-muted">Control overlay:</span>
        <Link href={`?service=${svc.code}&overlay=worst`} className={cn("rounded border px-1.5 py-0.5", overlay === "worst" && "border-accent")}>Worst status</Link>
        {caps.map((c) => <Link key={c.key} href={`?service=${svc.code}&overlay=${encodeURIComponent(c.name)}`} className={cn("rounded border px-1.5 py-0.5", overlay === c.name && "border-accent")}>{c.name}</Link>)}
      </div>
      <ArchDiagram nodes={nodes} edges={edges} overlay={overlay} />
      <p className="text-[12px] text-muted">Showing {nodes.length} of {assets.length} components in {svc.name}. Border: red missing/ineffective · blue unknown · amber partial · green verified · grey N/A.</p>
      <div className="grid gap-3 lg:grid-cols-2">
        <Card title="Architecture review history">
          {reviews.length === 0 ? <p className="text-[13px] text-muted">No reviews recorded for this service yet.</p> : <ul className="text-[13px]">{reviews.map((r) => <li key={r.id} className="border-t py-1 first:border-0">{fmtDateTime(r.createdAt)} · {r.actor?.name} · {r.action} · {JSON.stringify(r.detail)}</li>)}</ul>}
        </Card>
        {can(user, "finding:write") || can(user, "architecture:write") ? (
          <Card title="Create remediation task from review">
            <ActionForm action={createTask} submit="Create task">
              <input type="hidden" name="sourceType" value="ARCHITECTURE" /><input type="hidden" name="sourceRef" value={svc.code} />
              <div><label className={label} htmlFor="title">Task</label><input id="title" name="title" required minLength={5} className={input} placeholder="e.g. Add WAF in front of the public API gateway" /></div>
              <div><label className={label} htmlFor="dueDate">Due</label><input id="dueDate" name="dueDate" type="date" required className={input} defaultValue={daysFromNow(30).toISOString().slice(0, 10)} /></div>
            </ActionForm>
          </Card>
        ) : null}
      </div>
    </div>
  );
}
