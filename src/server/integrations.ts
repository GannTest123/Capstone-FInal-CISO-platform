// Read-only integration adapters. In this environment every adapter is MOCK:
// it reads the seeded records that stand in for the source system and reports
// honest counts and data-quality scores. No network calls are made.
import type { PrismaClient } from "@/generated/prisma/client";

export interface SyncResult { records: number; quality: number; message: string }

export const ADAPTERS: Record<string, (db: PrismaClient) => Promise<SyncResult>> = {
  jira: async (db) => { const [all, withKey] = await Promise.all([db.vulnerability.count(), db.vulnerability.count({ where: { jiraKey: { not: null } } })]); return { records: withKey, quality: pct(withKey, all), message: `${withKey}/${all} vulnerabilities carry a Jira key` }; },
  confluence: async (db) => { const n = await db.policy.count(); return { records: n, quality: pct(await db.policy.count({ where: { status: "APPROVED" } }), n), message: `${n} policy pages (share approved = quality)` }; },
  sharepoint: async (db) => { const [n, exp] = await Promise.all([db.evidence.count(), db.evidence.count({ where: { expiresAt: { lt: new Date() } } })]); return { records: n, quality: pct(n - exp, n), message: `${n} evidence files, ${exp} expired` }; },
  github: async (db) => { const n = await db.asset.count({ where: { assetType: "APPLICATION" } }); const lang = await db.asset.count({ where: { assetType: "APPLICATION", attributes: { path: ["language"], not: "null" } } }); return { records: n, quality: pct(lang, n), message: `${n} application repositories` }; },
  aws: async (db) => { const [n, inv] = await Promise.all([db.asset.count({ where: { assetType: "AWS_ACCOUNT" } }), db.asset.count({ where: { assetType: "AWS_ACCOUNT", inInventory: true } })]); return { records: n, quality: pct(inv, n), message: `${n} AWS accounts, ${n - inv} not in CMDB` }; },
  splunk: async (db) => { const [n, g] = await Promise.all([db.coverageCell.count({ where: { capability: { key: "MONITORING" }, status: { not: "GRAY" } } }), db.coverageCell.count({ where: { capability: { key: "MONITORING" }, status: "GREEN" } })]); return { records: n, quality: pct(g, n), message: `${g}/${n} assets with verified log onboarding` }; },
  crowdstrike: async (db) => { const [n, g] = await Promise.all([db.asset.count({ where: { assetType: "ENDPOINT" } }), db.coverageCell.count({ where: { capability: { key: "ENDPOINT" }, status: "GREEN" } })]); return { records: n, quality: pct(g, n), message: `${n} endpoints; ${g} with verified EDR` }; },
  tenable: async (db) => { const [n, cve] = await Promise.all([db.vulnerability.count(), db.vulnerability.count({ where: { cve: { not: null } } })]); return { records: n, quality: pct(cve, n), message: `${n} scanner findings, ${cve} with CVE` }; },
  entra: async (db) => { const n = await db.user.count(); return { records: n, quality: pct(await db.user.count({ where: { externalId: { not: null } } }), n), message: `${n} users; share linked to an Entra object ID = quality` }; },
  traceable: async (db) => { const [n, inv] = await Promise.all([db.asset.count({ where: { assetType: "API" } }), db.asset.count({ where: { assetType: "API", inInventory: true } })]); return { records: n, quality: pct(inv, n), message: `${n} APIs discovered, ${n - inv} missing from the inventory` }; },
};

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

export async function runSync(db: PrismaClient, key: string) {
  const adapter = ADAPTERS[key];
  const integ = await db.integration.findUnique({ where: { key } });
  if (!adapter || !integ) throw new Error(`Unknown integration ${key}`);
  try {
    const r = await adapter(db);
    return db.integration.update({ where: { key }, data: { lastSyncAt: new Date(), recordsSynced: r.records, dataQuality: r.quality, message: `MOCK adapter (no external connection): ${r.message}` } });
  } catch (e) {
    return db.integration.update({ where: { key }, data: { status: "ERROR", message: (e as Error).message.slice(0, 300) } });
  }
}
