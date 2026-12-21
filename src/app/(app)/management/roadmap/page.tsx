import { requirePage } from "@/server/guard";
import { prisma } from "@/server/db";
import { Card, PageHeader, Stat, StatGrid, Badge } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

export default async function Roadmap({ searchParams }: PageProps<"/management/roadmap">) {
  await requirePage("roadmap:read");
  const sp = await searchParams;
  const all = await prisma.roadmapItem.findMany({ include: { investment: true }, orderBy: [{ year: "asc" }, { quarter: "asc" }] });
  const items = typeof sp.theme === "string" ? all.filter((i) => i.theme === sp.theme) : all;
  const themes = [...new Set(all.map((i) => i.theme))];
  const periods = [...new Set(all.map((i) => `${i.year} Q${i.quarter}`))];
  return (
    <div className="space-y-3">
      <PageHeader title="Security Roadmap" description="Three-year security strategy by theme and quarter" />
      <StatGrid>
        <Stat label="Initiatives" value={all.length} />
        <Stat label="Done" value={all.filter((i) => i.status === "DONE").length} tone="ok" />
        <Stat label="In progress" value={all.filter((i) => i.status === "IN_PROGRESS").length} />
        <Stat label="At risk" value={all.filter((i) => i.status === "AT_RISK").length} tone="bad" />
        <Stat label="Average progress" value={`${Math.round(all.reduce((s, i) => s + i.progress, 0) / (all.length || 1))}%`} />
        <Stat label="Funded by investments" value={all.filter((i) => i.investmentId).length} />
      </StatGrid>
      <div className="flex flex-wrap gap-1 text-[13px]"><a href="?" className={cn("rounded border px-2 py-0.5", !sp.theme && "border-accent")}>All themes</a>{themes.map((t) => <a key={t} href={`?theme=${t}`} className={cn("rounded border px-2 py-0.5", sp.theme === t && "border-accent")}>{t}</a>)}</div>
      <Card title="Timeline">
        <div className="overflow-x-auto">
          <div className="grid min-w-[900px] gap-2" style={{ gridTemplateColumns: `140px repeat(${periods.length}, minmax(120px, 1fr))` }}>
            <div />{periods.map((p) => <div key={p} className="text-center text-[12px] font-medium text-muted">{p}</div>)}
            {themes.filter((t) => !sp.theme || t === sp.theme).map((t) => (
              <div key={t} className="contents">
                <div className="py-1 text-[13px] font-medium">{t}</div>
                {periods.map((p) => (
                  <div key={p} className="space-y-1 rounded bg-panel-2/40 p-1">
                    {items.filter((i) => i.theme === t && `${i.year} Q${i.quarter}` === p).map((i) => (
                      <div key={i.id} className="rounded border bg-panel p-1.5 text-[12px]" title={`${i.title} · ${i.ownerName}`}>
                        <div className="line-clamp-2 font-medium">{i.title}</div>
                        <div className="mt-1 h-1 rounded bg-panel-2"><div className={cn("h-1 rounded", i.status === "AT_RISK" ? "bg-bad" : i.status === "DONE" ? "bg-ok" : "bg-accent")} style={{ width: `${i.progress}%` }} /></div>
                        <div className="mt-0.5 flex justify-between text-muted"><Badge value={i.status} /><span className="tabular">{i.progress}%</span></div>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      </Card>
    </div>
  );
}
