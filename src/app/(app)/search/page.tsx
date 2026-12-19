import Link from "next/link";
import { requirePage } from "@/server/guard";
import { prisma } from "@/server/db";
import { Card, PageHeader, Badge } from "@/components/ui/primitives";
import { can, departmentScope, allowedClassifications } from "@/lib/rbac";

export default async function Search({ searchParams }: PageProps<"/search">) {
  const user = await requirePage();
  const q = String((await searchParams).q ?? "").trim().slice(0, 100);
  const has = q.length >= 2;
  const c = { contains: q, mode: "insensitive" as const };
  const scope = departmentScope(user);
  const [risks, findings, vulns, assets, vendors, products, policies, docs] = has ? await Promise.all([
    can(user, "risk:read") ? prisma.risk.findMany({ where: { ...scope, OR: [{ title: c }, { code: c }, { description: c }] }, take: 10 }) : [],
    can(user, "finding:read") ? prisma.finding.findMany({ where: { OR: [{ title: c }, { code: c }, { description: c }] }, take: 10 }) : [],
    can(user, "vuln:read") ? prisma.vulnerability.findMany({ where: { ...scope, OR: [{ title: c }, { code: c }, { cve: c }, { jiraKey: c }] }, take: 10 }) : [],
    can(user, "coverage:read") || can(user, "engineering:read") ? prisma.asset.findMany({ where: { ...scope, OR: [{ name: c }, { code: c }] }, take: 10 }) : [],
    can(user, "vendor:read") ? prisma.vendor.findMany({ where: { OR: [{ name: c }, { code: c }] }, take: 10 }) : [],
    can(user, "tool:read") ? prisma.securityProduct.findMany({ where: { OR: [{ name: c }, { vendorName: c }] }, take: 10 }) : [],
    can(user, "policy:read") ? prisma.policy.findMany({ where: { OR: [{ title: c }, { code: c }] }, take: 10 }) : [],
    can(user, "kb:read") ? prisma.document.findMany({ where: { title: c, classification: { in: allowedClassifications(user) } }, take: 10 }) : [],
  ]) : [[], [], [], [], [], [], [], []];
  const groups: { title: string; items: { key: string; label: string; sub?: string; href: string; badge?: string }[] }[] = [
    { title: "Risks", items: risks.map((r) => ({ key: r.id, label: `${r.code} · ${r.title}`, href: `/governance/risk-register/${r.code}`, badge: String(r.residualScore) })) },
    { title: "Findings", items: findings.map((f) => ({ key: f.id, label: `${f.code} · ${f.title}`, href: `/management/gap-analysis/${f.code}`, badge: f.severity })) },
    { title: "Vulnerabilities", items: vulns.map((v) => ({ key: v.id, label: `${v.code} · ${v.title}`, sub: v.cve ?? undefined, href: `/operations/vulnerabilities/${v.code}`, badge: v.severity })) },
    { title: "Assets", items: assets.map((a) => ({ key: a.id, label: `${a.code} · ${a.name}`, sub: a.assetType, href: `/management/coverage-matrix?asset=${a.code}` })) },
    { title: "Vendors", items: vendors.map((v) => ({ key: v.id, label: v.name, sub: v.category, href: "/governance/third-party", badge: v.assessmentStatus })) },
    { title: "Security products", items: products.map((p) => ({ key: p.id, label: p.name, sub: p.vendorName, href: `/management/tools/${p.code}`, badge: p.recommendation ?? undefined })) },
    { title: "Policies", items: policies.map((p) => ({ key: p.id, label: `${p.code} · ${p.title}`, href: "/governance/policies", badge: p.status })) },
    { title: "Documents", items: docs.map((d) => ({ key: d.id, label: d.title, href: `/intelligence/knowledge-base?q=${encodeURIComponent(q)}`, badge: d.classification })) },
  ].filter((g) => g.items.length);
  return (
    <div className="space-y-3">
      <PageHeader title={has ? `Search: “${q}”` : "Search"} description="Results are limited to what your role may see" synthetic={false} />
      {!has && <p className="text-[12px] text-muted">Type at least two characters in the search box.</p>}
      {has && groups.length === 0 && <p className="text-[12px] text-muted">No matching records you are allowed to see.</p>}
      <div className="grid gap-3 lg:grid-cols-2">
        {groups.map((g) => (
          <Card key={g.title} title={`${g.title} (${g.items.length})`}>
            <ul className="text-[12.5px]">{g.items.map((i) => <li key={i.key} className="flex items-center gap-2 border-t py-1 first:border-0"><Link className="min-w-0 flex-1 truncate text-accent hover:underline" href={i.href}>{i.label}</Link>{i.sub && <span className="text-[11px] text-muted">{i.sub}</span>}{i.badge && <Badge value={i.badge} />}</li>)}</ul>
          </Card>
        ))}
      </div>
    </div>
  );
}
