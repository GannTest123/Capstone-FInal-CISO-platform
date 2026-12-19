// Background jobs (Phase 1: run on demand or from cron; Phase 5 moves these to a Redis-backed queue).
// Usage: npx tsx scripts/jobs.ts [expire|snapshot|sync|all]
import "dotenv/config";
import { prisma } from "../src/server/db";
import { computeKpis } from "../src/server/metrics";
import { ADAPTERS, runSync } from "../src/server/integrations";

async function expireAcceptances(now: Date) {
  const r = await prisma.riskAcceptance.updateMany({ where: { status: { in: ["APPROVED", "PERIODIC_REVIEW"] }, expiresAt: { lt: now } }, data: { status: "EXPIRED" } });
  await prisma.auditLog.create({ data: { action: "job.expire_acceptances", entityType: "RiskAcceptance", detail: { expired: r.count } } });
  return `expired ${r.count} risk acceptance(s)`;
}

/** Store this month's KPI values so trend charts come from history rather than invented series. */
async function monthlySnapshot(now: Date) {
  const period = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const kpis = await computeKpis(prisma, now);
  await prisma.metricSnapshot.deleteMany({ where: { period, departmentId: null, metric: { in: kpis.map((k) => k.key) } } });
  await prisma.metricSnapshot.createMany({ data: kpis.map((k) => ({ metric: k.key, period, value: k.value, departmentId: null })) });
  await prisma.auditLog.create({ data: { action: "job.metric_snapshot", entityType: "MetricSnapshot", detail: { period: period.toISOString(), metrics: kpis.length } } });
  return `snapshot ${kpis.length} KPIs for ${period.toISOString().slice(0, 7)}`;
}

async function syncAll() {
  const out: string[] = [];
  for (const key of Object.keys(ADAPTERS)) {
    try { await runSync(prisma, key); out.push(`${key}: ok`); } catch (e) { out.push(`${key}: ${(e as Error).message}`); }
  }
  return `mock sync ${out.join(", ")}`;
}

async function main() {
  const job = process.argv[2] ?? "all";
  const now = new Date();
  const jobs: Record<string, () => Promise<string>> = { expire: () => expireAcceptances(now), snapshot: () => monthlySnapshot(now), sync: syncAll };
  const run = job === "all" ? Object.keys(jobs) : [job];
  for (const j of run) {
    if (!jobs[j]) throw new Error(`Unknown job ${j}. Use expire, snapshot, sync or all.`);
    console.log(`[${j}]`, await jobs[j]());
  }
  await prisma.$disconnect();
}
main().catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });
