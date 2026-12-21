import Link from "next/link";
import { requirePage } from "@/server/guard";
import { prisma } from "@/server/db";
import { Card, PageHeader, Stat, StatGrid, Badge } from "@/components/ui/primitives";
import { DataTable } from "@/components/ui/data-table";
import { cn, php } from "@/lib/utils";

export default async function Tools() {
  await requirePage("tool:read");
  const [products, caps] = await Promise.all([
    prisma.securityProduct.findMany({ include: { capabilities: { include: { capability: true } } }, orderBy: { name: "asc" } }),
    prisma.securityCapability.findMany({ orderBy: { ordinal: "asc" } }),
  ]);
  const now = new Date();
  const unused = products.reduce((s, p) => s + Math.max(0, p.purchasedLicenses - p.usedLicenses) * (p.purchasedLicenses ? Number(p.annualCostPhp) / p.purchasedLicenses : 0), 0);
  const overlap = caps.map((c) => ({ c, enabled: products.filter((p) => p.capabilities.some((x) => x.capabilityId === c.id && x.enabled)) })).filter((x) => x.enabled.length > 1);
  const renewals = products.filter((p) => p.renewalDate.getTime() - now.getTime() < 120 * 86400000 && p.renewalDate > now);
  return (
    <div className="space-y-3">
      <PageHeader title="Security Tools and Investments" description="Licences, deployment coverage, integration, effectiveness and KEEP…INVESTIGATE recommendations"
        actions={<Link href={`/intelligence/agents/INVESTMENT?q=${encodeURIComponent("Are we maximising our existing security tools? Recommend KEEP, OPTIMIZE, EXPAND, CONSOLIDATE, REPLACE, RETIRE, ACQUIRE or INVESTIGATE for each, with evidence.")}`} className="rounded border border-ai/40 px-2 py-1 text-[13px] text-ai hover:bg-ai/10">Run AI tool assessment</Link>} />
      <StatGrid>
        <Stat label="Products" value={products.length} />
        <Stat label="Annual cost" value={php(products.reduce((s, p) => s + Number(p.annualCostPhp), 0), { compact: true })} />
        <Stat label="Licence utilisation" value={`${Math.round((products.reduce((s, p) => s + p.usedLicenses, 0) / Math.max(1, products.reduce((s, p) => s + p.purchasedLicenses, 0))) * 100)}%`} />
        <Stat label="Cost of unused licences" value={php(unused, { compact: true })} tone="warn" sub="pro-rata, per year" />
        <Stat label="Overlapping capabilities" value={overlap.length} sub="≥2 products enabled" />
        <Stat label="Renewals in 120 days" value={renewals.length} tone={renewals.length ? "warn" : undefined} />
      </StatGrid>
      <Card title="Products">
        <DataTable exportName="security-tools" rows={products.map((p) => ({ code: p.code, name: p.name, vendor: p.vendorName, category: p.category, cost: Number(p.annualCostPhp), util: p.purchasedLicenses ? (p.usedLicenses / p.purchasedLicenses) * 100 : null, deploy: p.eligibleAssets ? (p.protectedAssets / p.eligibleAssets) * 100 : null, enabled: `${p.capabilities.filter((c) => c.enabled).length}/${p.capabilities.length}`, integration: p.integrationStatus, effectiveness: p.effectiveness, renewal: p.renewalDate.toISOString(), recommendation: p.recommendation, _href: `/management/tools/${p.code}` }))}
          columns={[{ key: "name", label: "Product", link: "_href" }, { key: "vendor", label: "Vendor", filter: true }, { key: "category", label: "Category", filter: true }, { key: "cost", label: "Annual cost", type: "php" }, { key: "util", label: "Licences used", type: "pct" }, { key: "deploy", label: "Deployment", type: "pct" }, { key: "enabled", label: "Caps enabled" }, { key: "integration", label: "Integration", type: "badge", filter: true }, { key: "effectiveness", label: "Effect.", type: "number" }, { key: "renewal", label: "Renewal", type: "date" }, { key: "recommendation", label: "Recommendation", type: "badge", filter: true }]} />
      </Card>
      <Card title="Capability overlap" subtitle="Rows: products. Columns: capabilities. Filled = enabled, outline = supported but not enabled. Columns highlighted where two or more products are enabled.">
        <div className="overflow-x-auto">
          <table className="border-separate border-spacing-[2px] text-[12px]">
            <thead><tr><th className="min-w-44 text-left font-medium text-muted">Product</th>{caps.map((c) => { const o = overlap.some((x) => x.c.id === c.id); return <th key={c.id} className={cn("w-14 align-bottom font-medium", o ? "text-warn" : "text-muted")}><div className="mx-auto w-14 leading-tight">{c.name}</div></th>; })}</tr></thead>
            <tbody>{products.map((p) => (
              <tr key={p.id}><td className="truncate pr-2"><Link href={`/management/tools/${p.code}`} className="hover:text-accent">{p.name}</Link></td>
                {caps.map((c) => { const pc = p.capabilities.find((x) => x.capabilityId === c.id); const o = overlap.some((x) => x.c.id === c.id);
                  return <td key={c.id}><div title={pc ? `${p.name}: ${c.name} ${pc.enabled ? "enabled" : "supported, not enabled"}` : ""} className={cn("mx-auto h-5 w-14 rounded-sm", pc?.enabled ? (o ? "bg-warn/70" : "bg-s1") : pc ? "border border-dashed border-muted" : "bg-panel-2/50")} style={pc?.enabled && !o ? { background: "var(--s1)" } : undefined} /></td>; })}
              </tr>
            ))}</tbody>
          </table>
        </div>
        <ul className="mt-2 text-[13px]">{overlap.map((x) => <li key={x.c.id}><b>{x.c.name}</b>: {x.enabled.map((p) => p.name).join(", ")}</li>)}</ul>
      </Card>
      <p className="text-[12px] text-muted">Recommendation scale: {["KEEP", "OPTIMIZE", "EXPAND", "CONSOLIDATE", "REPLACE", "RETIRE", "ACQUIRE", "INVESTIGATE"].map((r) => <Badge key={r} value={r} className="mr-1" />)}</p>
    </div>
  );
}
