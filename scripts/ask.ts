// CLI: npx tsx scripts/ask.ts [AGENT_KEY] "question"   (uses AI_PROVIDER from .env)
import "dotenv/config";
import { prisma } from "../src/server/db";
import { loadSessionUser } from "../src/server/users";
import { runAgent } from "../src/server/ai/orchestrator";
import { AGENTS } from "../src/lib/agents";
async function main() {
  const args = process.argv.slice(2);
  const named = AGENTS.some((a) => a.key === args[0]);
  const agentKey = named ? args[0] : "DEPUTY_CISO", q = named ? args.slice(1) : args;
  const user = (await loadSessionUser(prisma, { email: process.env.ASK_AS ?? "ciso@demo.bank" }))!;
  const r = await runAgent({ db: prisma, user, agentKey, question: q.join(" "), persist: false });
  console.log(JSON.stringify({ status: r.status, tools: r.toolsCalled, latency: r.latencyMs, challenger: r.challenger, output: r.output }, null, 2).slice(0, 6000));
}
main().finally(() => prisma.$disconnect());
