// Checks the Langfuse connection: sends one small test trace with a score, then reads it back.
//   npx tsx scripts/langfuse-check.ts
// Needs LANGFUSE_PUBLIC_KEY, LANGFUSE_SECRET_KEY and LANGFUSE_BASE_URL in .env. Prints no keys.
import "dotenv/config";
import { RunTracer, sendScores, tracingEnabled } from "../src/server/ai/tracing";

async function main() {
  if (!tracingEnabled()) { console.error("Langfuse is not configured: set LANGFUSE_PUBLIC_KEY and LANGFUSE_SECRET_KEY in .env."); process.exit(2); }
  const base = (process.env.LANGFUSE_BASE_URL ?? process.env.LANGFUSE_HOST ?? "https://cloud.langfuse.com").replace(/\/+$/, "");
  process.env.LANGFUSE_ENVIRONMENT ??= "connection-check";
  const t = new RunTracer();
  const span = t.span("agent:CONNECTION_CHECK", undefined, { input: "Langfuse connection check (synthetic)" });
  t.end(span, { output: "ok" });
  const sent = await t.send({ name: "langfuse-connection-check", input: "Langfuse connection check (synthetic)", output: "ok", tags: ["check"] });
  if (!sent) { console.error(`Sending to ${base} failed (see the warning above). Check the keys, the region URL and the network.`); process.exit(1); }
  if (!(await sendScores([{ traceId: t.traceId, name: "connection_check", value: 1 }]))) { console.error("The trace was sent, but its score was not accepted (see the warning above)."); process.exit(1); }
  const auth = Buffer.from(`${process.env.LANGFUSE_PUBLIC_KEY}:${process.env.LANGFUSE_SECRET_KEY}`).toString("base64");
  for (let i = 0; i < 12; i++) { // ingestion is asynchronous: allow up to about a minute
    await new Promise((r) => setTimeout(r, 5000));
    const res = await fetch(`${base}/api/public/v2/observations?traceId=${t.traceId}&limit=1`, { headers: { authorization: `Basic ${auth}` } });
    if (res.status === 401 || res.status === 403) { console.error(`Langfuse rejected the keys (HTTP ${res.status}). Check that the public and secret key are from the same pair and the region URL is right.`); process.exit(1); }
    if (res.ok && (await res.json()).data?.length) { console.log(`OK: trace ${t.traceId} is in Langfuse (${base}). Open Tracing in the project to see it.`); return; }
  }
  console.error(`Sent, but the trace was not readable after a minute (trace ${t.traceId}). Check the Langfuse UI.`);
  process.exit(1);
}
main();
