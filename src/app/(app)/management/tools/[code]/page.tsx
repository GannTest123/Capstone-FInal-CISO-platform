import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePage } from "@/server/guard";
import { prisma } from "@/server/db";
import { Card, KV, PageHeader, Badge, Notice } from "@/components/ui/primitives";
import { fmtDate, php } from "@/lib/utils";

export default async function Tool({ params }: PageProps<"/management/tools/[code]">) {
  await requirePage("tool:read");
  const { code } = await params;
  const p = await prisma.securityProduct.findUnique({ where: { code }, include: { vendor: true, capabilities: { include: { capability: true } }, implementations: { include: { control: { include: { mappings: { include: { requirement: { include: { framework: true } } } } } } } } } });
  if (!p) notFound();
  const capIds = p.capabilities.map((c) => c.capabilityId);
  const [cells, findings] = await Promise.all([
    prisma.coverageCell.groupBy({ by: ["status"], where: { productId: p.id }, _count: { _all: true } }),
    prisma.finding.findMany({ where: { status: { in: ["OPEN", "IN_PROGRESS"] }, OR: [{ title: { contains: p.name.split(" ")[0], mode: "insensitive" } }, { recommendation: { contains: p.name.split(" ")[0], mode: "insensitive" } }] }, take: 8 }),
  ]);
  const gapCells = await prisma.coverageCell.count({ where: { capabilityId: { in: capIds }, status: { in: ["RED", "AMBER"] } } });
  const n = (s: string) => cells.find((c) => c.status === s)?._count._all ?? 0;
  const reqs = [...new Set(p.implementations.flatMap((i) => i.control.mappings.map((m) => `${m.requirement.framework.code} ${m.requirement.ref}`)))];
  return (
    <div className="space-y-3">
      <PageHeader title={p.name} description={`${p.vendorName} · ${p.category}`} actions={<Badge value={p.recommendation} />} />
      {p.recommendation && <Notice tone="ai"><b>{p.recommendation}</b>: {p.recommendationWhy} <span className="text-muted">(Rule-based assessment from licence use, deployment, integration and effectiveness. Ask the Security Investment agent for an evidence-cited review.)</span></Notice>}
      <Card title="Product">
        <KV cols={4} items={[
          ["Vendor", p.vendor ? `${p.vendor.name} (tier ${p.vendor.tier})` : p.vendorName], ["Security category", p.category], ["Business owner", p.businessOwner], ["Technical owner", p.technicalOwner],
          ["Annual cost", php(Number(p.annualCostPhp))], ["Contract start", fmtDate(p.contractStart)], ["Renewal date", fmtDate(p.renewalDate)], ["Integration status", <Badge key="i" value={p.integrationStatus} />],
          ["Purchased licences", p.purchasedLicenses.toLocaleString()], ["Used licences", `${p.usedLicenses.toLocaleString()} (${p.purchasedLicenses ? Math.round((p.usedLicenses / p.purchasedLicenses) * 100) : 0}%)`], ["Eligible assets", p.eligibleAssets.toLocaleString()], ["Protected assets", `${p.protectedAssets.toLocaleString()} (${p.eligibleAssets ? Math.round((p.protectedAssets / p.eligibleAssets) * 100) : 0}%)`],
          ["Operational effectiveness", `${p.effectiveness}/100`], ["Dependencies", p.dependencies.join(", ")], ["Coverage cells (this product)", `${n("GREEN")} verified · ${n("AMBER")} partial · ${n("RED")} ineffective`], ["Coverage gaps in its capabilities", `${gapCells.toLocaleString()} cells partial or missing`],
        ]} />
      </Card>
      <div className="grid gap-3 lg:grid-cols-3">
        <Card title="Capabilities">
          <ul className="text-[13px]">{p.capabilities.map((c) => <li key={c.id} className="flex justify-between border-t py-1 first:border-0"><span>{c.capability.name}</span>{c.enabled ? <Badge value="ENABLED" className="text-ok" /> : <Badge value="NOT_ENABLED" />}</li>)}</ul>
        </Card>
        <Card title="Related compliance requirements">
          {reqs.length ? <ul className="text-[13px]">{reqs.map((r) => <li key={r} className="border-t py-1 first:border-0">{r}</li>)}</ul> : <p className="text-[13px] text-muted">No control implementations recorded for this product.</p>}
        </Card>
        <Card title="Related open findings">
          {findings.length ? <ul className="text-[13px]">{findings.map((f) => <li key={f.id} className="border-t py-1 first:border-0"><Link className="font-mono text-[12px] text-accent" href={`/management/gap-analysis/${f.code}`}>{f.code}</Link> {f.title}</li>)}</ul> : <p className="text-[13px] text-muted">None matched.</p>}
        </Card>
      </div>
    </div>
  );
}
