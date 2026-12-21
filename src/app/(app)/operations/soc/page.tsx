import Link from "next/link";
import { requirePage } from "@/server/guard";
import { prisma } from "@/server/db";
import { Card, PageHeader, Stat, StatGrid, Badge } from "@/components/ui/primitives";
import { BarViz } from "@/components/charts/charts";

export default async function Soc() {
  await requirePage("soc:read");
  const [incs, det, intel, monCells, monCap] = await Promise.all([
    prisma.incident.findMany({ orderBy: { detectedAt: "desc" } }),
    prisma.detectionCoverage.findMany(),
    prisma.threatIntel.findMany({ where: { relevant: true }, orderBy: { publishedAt: "desc" }, take: 5 }),
    prisma.coverageCell.groupBy({ by: ["status"], where: { capability: { key: "MONITORING" } }, _count: { _all: true } }),
    prisma.securityCapability.findUnique({ where: { key: "MONITORING" } }),
  ]);
  const n = (s: string) => monCells.find((c) => c.status === s)?._count._all ?? 0;
  const appl = n("GREEN") + n("AMBER") + n("RED") + n("BLUE");
  const cats = [...new Set(incs.map((i) => i.category))].map((c) => ({ category: c, open: incs.filter((i) => i.category === c && i.status !== "CLOSED").length, closed: incs.filter((i) => i.category === c && i.status === "CLOSED").length, href: "/operations/incidents" }));
  return (
    <div className="space-y-3">
      <PageHeader title="SOC Operations" description="Security operations at a glance: incidents, monitoring coverage, detections and current threats" />
      <StatGrid>
        <Stat label="Open incidents" value={incs.filter((i) => i.status === "OPEN").length} tone="bad" href="/operations/incidents" />
        <Stat label="Contained, not resolved" value={incs.filter((i) => i.status === "CONTAINED").length} tone="warn" />
        <Stat label="Monitoring coverage" value={appl ? `${((n("GREEN") / appl) * 100).toFixed(1)}%` : "—"} sub={`${n("RED")} assets missing ${monCap?.name.toLowerCase()}`} href="/management/coverage-matrix?cap=MONITORING" />
        <Stat label="Unknown monitoring" value={n("BLUE")} tone="info" sub="awaiting evidence" />
        <Stat label="ATT&CK techniques covered" value={`${det.filter((d) => d.status === "COVERED").length}/${det.length}`} href="/operations/detection" />
        <Stat label="Relevant threat reports" value={intel.length} href="/operations/threat-intel" />
      </StatGrid>
      <div className="grid gap-3 lg:grid-cols-2">
        <Card title="Incidents by category"><BarViz data={cats} x="category" series={[{ key: "open", label: "Not closed", stack: "a" }, { key: "closed", label: "Closed", stack: "a" }]} height={220} /></Card>
        <Card title="Latest relevant threat intelligence">
          <ul className="divide-y text-[13px]">{intel.map((t) => <li key={t.id} className="py-1.5"><div className="flex items-center gap-2"><Badge value={t.severity} /><span className="font-medium">{t.title}</span></div><p className="text-muted">{t.source} · {t.publishedAt.toISOString().slice(0, 10)} · {t.techniques.join(", ")}</p></li>)}</ul>
          <Link href="/operations/threat-intel" className="text-[13px] text-accent">All threat intelligence</Link>
        </Card>
      </div>
    </div>
  );
}
