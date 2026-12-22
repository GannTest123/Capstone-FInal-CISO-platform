// Measures the response cache: each question runs once without the cache (miss) and three times from it (hit).
//   npx tsx scripts/cache-check.ts            (uses AI_PROVIDER from .env; run against a LOCAL database)
// Writes eval/results/cache-<provider>.json and prints a Markdown table. Also shows that an audited data change
// invalidates the entry. Prints no keys or passwords.
import "dotenv/config";
import fs from "node:fs";
import { prisma } from "../src/server/db";
import { loadSessionUser } from "../src/server/users";
import { runAgent, DEFAULT_VARIANT } from "../src/server/ai/orchestrator";
import { getProvider } from "../src/server/ai/providers";
import { cacheKey, getCached, putCached } from "../src/server/ai/cache";

const QUESTIONS = [
  "A vendor that hosts our mobile banking app reported a cyber incident this morning. What must we report to the BSP, and by when?",
  "What are our top ten cybersecurity gaps?",
  "What risks should I present to the board?",
  "What does the Data Privacy Act require when personal data is breached?",
  "Which of our vendors handle personal data, and what must their contracts include?",
];

async function main() {
  if (process.env.VERCEL || /supabase/.test(process.env.DATABASE_URL ?? "")) throw new Error("Run this against a local database only.");
  const user = (await loadSessionUser(prisma, { email: "ciso@demo.bank" }))!;
  const provider = getProvider();
  const rows: { q: string; missMs: number; hitMs: number[]; costUsd: number; status: string; same: boolean }[] = [];
  for (const q of QUESTIONS) {
    const key = await cacheKey(prisma, { agentKey: "DEPUTY_CISO", question: q, user, provider: provider.name, model: provider.model, variant: DEFAULT_VARIANT });
    await prisma.aiResponseCache.deleteMany({ where: { key } });
    // Miss: the same steps as the app (key, lookup, full agent run, store).
    let t = Date.now();
    const k1 = await cacheKey(prisma, { agentKey: "DEPUTY_CISO", question: q, user, provider: provider.name, model: provider.model, variant: DEFAULT_VARIANT });
    const miss = await getCached(prisma, k1);
    if (miss) throw new Error("expected a miss");
    const r = await runAgent({ db: prisma, user, agentKey: "DEPUTY_CISO", question: q, provider, persist: false });
    if (r.status === "SUCCEEDED") await putCached(prisma, k1, "DEPUTY_CISO", r.output.answer, { agentKey: "DEPUTY_CISO", output: r.output, status: r.status, latencyMs: r.latencyMs, costUsd: r.costUsd }, null);
    const missMs = Date.now() - t;
    // Hits: a reworded-only-by-case/spacing question must hit too.
    const hitMs: number[] = []; let same = true;
    for (const variant of [q, q.toUpperCase(), `  ${q}  `]) {
      t = Date.now();
      const k = await cacheKey(prisma, { agentKey: "DEPUTY_CISO", question: variant, user, provider: provider.name, model: provider.model, variant: DEFAULT_VARIANT });
      const hit = await getCached(prisma, k);
      hitMs.push(Date.now() - t);
      same = same && !!hit && hit.content === r.output.answer;
    }
    rows.push({ q, missMs, hitMs, costUsd: r.costUsd, status: r.status, same });
    console.error(`${r.status} miss ${missMs} ms, hits ${hitMs.join("/")} ms`);
  }
  // Invalidation: an audited data change makes every older entry stale.
  const k0 = await cacheKey(prisma, { agentKey: "DEPUTY_CISO", question: QUESTIONS[0], user, provider: provider.name, model: provider.model, variant: DEFAULT_VARIANT });
  const before = !!(await getCached(prisma, k0));
  await new Promise((res) => setTimeout(res, 20));
  await prisma.auditLog.create({ data: { actorId: user.id, action: "cache_check.data_change", entityType: "Risk", entityId: null, detail: { note: "synthetic write to test cache invalidation" } } });
  const after = !!(await getCached(prisma, k0));
  const left = await prisma.aiResponseCache.count();

  const med = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
  const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
  const out = { provider: provider.name, model: provider.model, at: new Date().toISOString(), rows, invalidation: { hitBeforeWrite: before, hitAfterWrite: after, entriesLeft: left } };
  fs.mkdirSync("eval/results", { recursive: true });
  fs.writeFileSync(`eval/results/cache-${provider.name}.json`, JSON.stringify(out, null, 2));
  console.log(`| # | Question | Status | Miss (ms) | Hit, median of 3 (ms) | Speed-up | Cost saved per hit | Same answer |\n|---|---|---|---|---|---|---|---|`);
  rows.forEach((x, i) => console.log(`| ${i + 1} | ${x.q.slice(0, 60)}${x.q.length > 60 ? "…" : ""} | ${x.status} | ${x.missMs} | ${med(x.hitMs)} | ${Math.round(x.missMs / Math.max(1, med(x.hitMs)))}× | $${x.costUsd.toFixed(4)} | ${x.same ? "yes" : "no"} |`));
  console.log(`\nMean miss ${Math.round(sum(rows.map((x) => x.missMs)) / rows.length)} ms; mean hit ${Math.round(sum(rows.map((x) => med(x.hitMs))) / rows.length)} ms. Invalidation: hit before write ${before}, hit after write ${after}.`);
}
main().finally(() => prisma.$disconnect());
