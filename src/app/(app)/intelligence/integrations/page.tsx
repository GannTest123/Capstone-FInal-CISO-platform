import { requirePage } from "@/server/guard";
import { prisma } from "@/server/db";
import { Card, PageHeader, Stat, StatGrid, Badge, Notice, btn } from "@/components/ui/primitives";
import { syncIntegration } from "@/app/actions/integrations";
import { fmtDateTime } from "@/lib/utils";

export default async function Integrations() {
  const user = await requirePage("integration:read");
  const ints = await prisma.integration.findMany({ orderBy: { name: "asc" } });
  const canSync = user.permissions.includes("admin:write") || user.permissions.includes("scope:all");
  return (
    <div className="space-y-3">
      <PageHeader title="Integrations" description="Read-only adapters and integration health" />
      <Notice tone="warn">All adapters run in MOCK mode: they read the seeded records that stand in for each source system and make no external connections. Live connectors (OAuth, API tokens in a secrets manager) are Phase 5.</Notice>
      <StatGrid>
        <Stat label="Adapters" value={ints.length} />
        <Stat label="Mode" value="READ ONLY" />
        <Stat label="Mock" value={ints.filter((i) => i.status === "MOCK").length} tone="warn" />
        <Stat label="Errors" value={ints.filter((i) => i.status === "ERROR").length} tone="bad" />
        <Stat label="Synced at least once" value={ints.filter((i) => i.lastSyncAt).length} />
        <Stat label="Average data quality" value={`${Math.round(ints.filter((i) => i.dataQuality !== null).reduce((s, i) => s + (i.dataQuality ?? 0), 0) / Math.max(1, ints.filter((i) => i.dataQuality !== null).length))}%`} />
      </StatGrid>
      <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
        {ints.map((i) => (
          <Card key={i.id} title={i.name} subtitle={i.category} actions={<><Badge value={i.status} /><Badge value={i.mode} /></>}>
            <div className="text-[12px]">
              <div className="flex justify-between"><span className="text-muted">Last sync</span><span>{fmtDateTime(i.lastSyncAt)}</span></div>
              <div className="flex justify-between"><span className="text-muted">Records</span><span className="tabular">{i.recordsSynced.toLocaleString()}</span></div>
              <div className="flex justify-between"><span className="text-muted">Data quality</span><span className="tabular">{i.dataQuality === null ? "—" : `${i.dataQuality}%`}</span></div>
              {i.message && <p className="mt-1 text-[11px] text-muted">{i.message}</p>}
              {canSync && <form action={syncIntegration} className="mt-2"><input type="hidden" name="key" value={i.key} /><button className={btn}>Run mock sync</button></form>}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
