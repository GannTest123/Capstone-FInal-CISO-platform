import { requirePage } from "@/server/guard";
import { prisma } from "@/server/db";
import { Card, PageHeader, Stat, StatGrid } from "@/components/ui/primitives";
import { DataTable } from "@/components/ui/data-table";
import { BarViz, DonutViz } from "@/components/charts/charts";
import { php } from "@/lib/utils";

export default async function Budget({ searchParams }: PageProps<"/management/budget">) {
  await requirePage("budget:read");
  const sp = await searchParams;
  const years = (await prisma.budgetLine.findMany({ distinct: ["fiscalYear"], select: { fiscalYear: true }, orderBy: { fiscalYear: "asc" } })).map((y) => y.fiscalYear);
  const fy = Number(sp.fy) || new Date().getUTCFullYear();
  const [lines, products, invs] = await Promise.all([
    prisma.budgetLine.findMany({ include: { department: true } }),
    prisma.securityProduct.findMany({ orderBy: { renewalDate: "asc" } }),
    prisma.investment.findMany({ where: { status: { in: ["APPROVED", "PROPOSED", "IN_REVIEW"] } } }),
  ]);
  const cur = lines.filter((l) => l.fiscalYear === fy);
  const planned = cur.reduce((s, l) => s + Number(l.plannedPhp), 0), actual = cur.reduce((s, l) => s + Number(l.actualPhp), 0);
  const cats = [...new Set(cur.map((l) => l.category))].map((c) => ({ category: c.replaceAll("_", " "), planned: cur.filter((l) => l.category === c).reduce((s, l) => s + Number(l.plannedPhp), 0), actual: cur.filter((l) => l.category === c).reduce((s, l) => s + Number(l.actualPhp), 0) }));
  const multi = years.map((y) => ({ year: String(y), planned: lines.filter((l) => l.fiscalYear === y).reduce((s, l) => s + Number(l.plannedPhp), 0) / 1e6, actual: lines.filter((l) => l.fiscalYear === y).reduce((s, l) => s + Number(l.actualPhp), 0) / 1e6 }));
  const now = new Date();
  const renewals = products.filter((p) => p.renewalDate > now && p.renewalDate.getTime() - now.getTime() < 365 * 86400000);
  return (
    <div className="space-y-3">
      <PageHeader title="Budget Management" description="Annual and multi-year security budget, plan vs actual, vendor renewals and investments (PHP)" actions={<div className="flex gap-1 text-[12px]">{years.map((y) => <a key={y} href={`?fy=${y}`} className={`rounded border px-2 py-0.5 ${y === fy ? "border-accent font-medium" : "text-muted"}`}>FY{y}</a>)}</div>} />
      <StatGrid>
        <Stat label={`FY${fy} planned`} value={php(planned, { compact: true })} />
        <Stat label={`FY${fy} actual`} value={php(actual, { compact: true })} />
        <Stat label="Utilisation" value={planned ? `${((actual / planned) * 100).toFixed(1)}%` : "—"} />
        <Stat label="Variance" value={php(planned - actual, { compact: true })} tone={actual > planned ? "bad" : "ok"} />
        <Stat label="Renewals next 12 months" value={php(renewals.reduce((s, p) => s + Number(p.annualCostPhp), 0), { compact: true })} sub={`${renewals.length} products`} />
        <Stat label="Proposed/approved investments" value={php(invs.reduce((s, i) => s + Number(i.amountPhp), 0), { compact: true })} href="/management/investments" />
      </StatGrid>
      <div className="grid gap-3 lg:grid-cols-3">
        <Card title={`Plan vs actual by category, FY${fy}`} className="lg:col-span-2"><BarViz data={cats} x="category" series={[{ key: "planned", label: "Planned" }, { key: "actual", label: "Actual" }]} height={230} /></Card>
        <Card title="Distribution (planned)"><DonutViz data={cats} nameKey="category" valueKey="planned" format="php" height={230} /></Card>
        <Card title="Multi-year plan (PHP millions)" className="lg:col-span-1"><BarViz data={multi} x="year" series={[{ key: "planned", label: "Planned" }, { key: "actual", label: "Actual" }]} height={200} /></Card>
        <Card title="Vendor renewals (next 12 months)" className="lg:col-span-2"><DataTable pageSize={8} rows={renewals.map((p) => ({ name: p.name, vendor: p.vendorName, renewal: p.renewalDate.toISOString(), cost: Number(p.annualCostPhp), util: p.purchasedLicenses ? (p.usedLicenses / p.purchasedLicenses) * 100 : null, rec: p.recommendation }))} columns={[{ key: "name", label: "Product" }, { key: "vendor", label: "Vendor" }, { key: "renewal", label: "Renewal", type: "date" }, { key: "cost", label: "Annual cost", type: "php" }, { key: "util", label: "Licences used", type: "pct" }, { key: "rec", label: "Recommendation", type: "badge" }]} /></Card>
      </div>
      <Card title="Budget lines"><DataTable exportName={`budget-fy${fy}`} rows={cur.map((l) => ({ category: l.category, dept: l.department.code, planned: Number(l.plannedPhp), actual: Number(l.actualPhp), variance: Number(l.plannedPhp) - Number(l.actualPhp) }))} columns={[{ key: "category", label: "Category", filter: true }, { key: "dept", label: "Department", filter: true }, { key: "planned", label: "Planned", type: "php" }, { key: "actual", label: "Actual", type: "php" }, { key: "variance", label: "Variance", type: "php" }]} /></Card>
    </div>
  );
}
