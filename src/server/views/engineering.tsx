import { prisma } from "@/server/db";
import { Card, PageHeader, Stat, StatGrid } from "@/components/ui/primitives";
import { DataTable, type Col } from "@/components/ui/data-table";
import { BarViz } from "@/components/charts/charts";
import type { SessionUser } from "@/lib/rbac";

/** Shared page for the Security Engineering views: assets of given types, their coverage and related findings. */
export async function EngineeringView({ user, title, description, assetTypes, capabilities, domains, extraCols = [], attrCols = [], children }: {
  user: SessionUser; title: string; description: string; assetTypes: string[]; capabilities: string[]; domains: string[];
  extraCols?: Col[]; attrCols?: { key: string; label: string }[]; children?: React.ReactNode;
}) {
  const scope = user.permissions.includes("scope:all") ? {} : { departmentId: user.departmentId };
  const where = { assetType: { in: assetTypes }, ...scope };
  const [assets, cells, findings, vulnCounts] = await Promise.all([
    prisma.asset.findMany({ where, include: { businessService: true, department: true }, orderBy: [{ criticality: "desc" }, { code: "asc" }] }),
    prisma.coverageCell.groupBy({ by: ["capabilityId", "status"], where: { asset: where, capability: { key: { in: capabilities } } }, _count: { _all: true } }),
    prisma.finding.findMany({ where: { domain: { in: domains } }, include: { businessService: true }, orderBy: { dueDate: "asc" } }),
    prisma.vulnerability.groupBy({ by: ["assetId"], where: { asset: where, status: { in: ["OPEN", "IN_PROGRESS", "REOPENED"] } }, _count: { _all: true } }),
  ]);
  const caps = await prisma.securityCapability.findMany({ where: { key: { in: capabilities } }, orderBy: { ordinal: "asc" } });
  const vc = new Map(vulnCounts.map((v) => [v.assetId, v._count._all]));
  const n = (capId: string, s: string) => cells.find((c) => c.capabilityId === capId && c.status === s)?._count._all ?? 0;
  const covData = caps.map((c) => ({ capability: c.name, verified: n(c.id, "GREEN"), partial: n(c.id, "AMBER"), missing: n(c.id, "RED"), unknown: n(c.id, "BLUE"), href: `/management/coverage-matrix?cap=${c.key}&type=${assetTypes[0]}` }));
  const applicable = covData.reduce((s, c) => s + c.verified + c.partial + c.missing + c.unknown, 0);
  const verified = covData.reduce((s, c) => s + c.verified, 0);
  const unknown = covData.reduce((s, c) => s + c.unknown, 0);

  const rows = assets.map((a) => {
    const attrs = (a.attributes ?? {}) as Record<string, unknown>;
    return {
      code: a.code, name: a.name, type: a.assetType, env: a.environment, criticality: a.criticality, internet: a.internetFacing,
      inventory: a.inInventory ? "IN_INVENTORY" : "NOT_IN_INVENTORY", service: a.businessService?.name ?? null, dept: a.department.code, owner: a.ownerName,
      openVulns: vc.get(a.id) ?? 0, _href: `/management/coverage-matrix?asset=${a.code}`,
      ...Object.fromEntries(attrCols.map((c) => [c.key, attrs[c.key] === undefined ? null : String(attrs[c.key])])),
    };
  });

  return (
    <div className="space-y-3">
      <PageHeader title={title} description={description} />
      <StatGrid>
        <Stat label="Assets in scope" value={assets.length.toLocaleString()} sub={scope.departmentId ? `your department only` : "all departments"} />
        <Stat label="Internet-facing" value={assets.filter((a) => a.internetFacing).length} />
        <Stat label="Not in inventory" value={assets.filter((a) => !a.inInventory).length} tone={assets.some((a) => !a.inInventory) ? "warn" : undefined} sub="discovered, not registered" />
        <Stat label="Verified coverage" value={applicable ? `${((verified / applicable) * 100).toFixed(1)}%` : "—"} sub="N/A excluded" tone="ok" />
        <Stat label="Unknown coverage" value={unknown.toLocaleString()} sub="cells awaiting evidence" tone="info" />
        <Stat label="Related open findings" value={findings.filter((f) => ["OPEN", "IN_PROGRESS"].includes(f.status)).length} href={`/management/gap-analysis?domain=${encodeURIComponent(domains[0])}`} />
      </StatGrid>
      <div className="grid gap-3 lg:grid-cols-2">
        <Card title="Coverage by capability" subtitle="Click a bar to open the coverage matrix">
          <BarViz data={covData} x="capability" layout="vertical" height={Math.max(140, caps.length * 34)} series={[{ key: "verified", label: "Verified", color: "var(--ok)", stack: "a" }, { key: "partial", label: "Partial", color: "var(--warn)", stack: "a" }, { key: "missing", label: "Missing", color: "var(--bad)", stack: "a" }, { key: "unknown", label: "Unknown", color: "var(--info)", stack: "a" }]} />
        </Card>
        <Card title="Related findings" subtitle={`Domains: ${domains.join(", ")}`}>
          <DataTable pageSize={8} rows={findings.map((f) => ({ code: f.code, title: f.title, severity: f.severity, status: f.status, verification: f.verification, service: f.businessService?.name ?? null, _href: `/management/gap-analysis/${f.code}` }))}
            columns={[{ key: "code", label: "ID", type: "mono", link: "_href" }, { key: "title", label: "Title" }, { key: "severity", label: "Severity", type: "badge", filter: true }, { key: "status", label: "Status", type: "badge" }, { key: "verification", label: "Verified?", type: "badge" }]} />
        </Card>
      </div>
      {children}
      <Card title="Asset inventory">
        <DataTable exportName={title.toLowerCase().replaceAll(" ", "-")} rows={rows} columns={[
          { key: "code", label: "Asset", type: "mono", link: "_href" }, { key: "name", label: "Name" }, ...(assetTypes.length > 1 ? [{ key: "type", label: "Type", type: "badge" as const, filter: true }] : []),
          { key: "env", label: "Env", filter: true }, { key: "criticality", label: "Crit.", type: "number" }, { key: "internet", label: "Internet", type: "bool" },
          { key: "inventory", label: "Inventory", type: "badge", filter: true }, ...attrCols.map((c) => ({ key: c.key, label: c.label, filter: true })),
          { key: "service", label: "Business service", filter: true }, { key: "dept", label: "Dept", filter: true }, { key: "openVulns", label: "Open vulns", type: "number" }, ...extraCols,
        ]} />
      </Card>
    </div>
  );
}
