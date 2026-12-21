/* eslint-disable @typescript-eslint/no-explicit-any */
// Evaluation harness.
//   npx tsx scripts/eval.ts retrieval --mode vector|hybrid --label baseline
//   npx tsx scripts/eval.ts rag       --mode vector|hybrid --label baseline [--judge anthropic]
//   npx tsx scripts/eval.ts agents    --label baseline
//   npx tsx scripts/eval.ts prompts   --provider anthropic        (Activity 7; needs a real model)
// Results: eval/results/<suite>-<label>.json and .md
import "dotenv/config";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { prisma } from "../src/server/db";
import { loadSessionUser } from "../src/server/users";
import { runAgent, type RunResult } from "../src/server/ai/orchestrator";
import { retrieve, type RetrievalMode } from "../src/server/rag/retrieve";
import { accessScope } from "../src/server/ai/tools";
import { getProvider } from "../src/server/ai/providers";
import { sendScores, tracingEnabled } from "../src/server/ai/tracing";
import { tokenize } from "../src/server/rag/embed";
import type { PromptVariant } from "../src/server/ai/prompts";

const args = process.argv.slice(2);
const suite = args[0];
const opt = (k: string, d?: string) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : d; };
const mode = (opt("mode", "hybrid") as RetrievalMode);
const label = opt("label", `${mode}`)!;
const providerName = opt("provider", process.env.AI_PROVIDER ?? "mock")!;
// "llm" = LLM-as-judge on the same provider as the run ("anthropic" kept as an alias).
const judgeOpt = opt("judge", providerName === "mock" ? "heuristic" : "llm")!;
const judge = judgeOpt === "anthropic" ? "llm" : judgeOpt;
// Fail loudly instead of silently falling back to the mock when a real model was requested.
if (providerName !== "mock" && getProvider(providerName).name !== providerName) {
  console.error(`Requested --provider ${providerName}, but no credentials were found (set OPENAI_API_KEY for openai, or ANTHROPIC_API_KEY or ant auth login for anthropic). Refusing to run on the mock.`);
  process.exit(2);
}
// Only claim a manual review when one was recorded: pass --hand-checked "R03,R09,R14,R20,U01".
const handChecked = opt("hand-checked");
const NOW = new Date("2026-12-19T08:00:00Z");
// Langfuse: when LANGFUSE_* keys are set, every run is traced in the "evaluation" environment and its scores are attached
// to the trace (names: faithfulness, answer_relevancy, context_recall, ... ; scenario_pass for agents). Off with --no-trace.
if (args.includes("--no-trace")) process.env.LANGFUSE_TRACING = "false";
process.env.LANGFUSE_ENVIRONMENT ??= "evaluation";
const traceTags = (...t: string[]) => ["eval", `label:${label}`, ...t];
if (tracingEnabled()) console.log(`Langfuse tracing on (environment=${process.env.LANGFUSE_ENVIRONMENT}, tag label:${label})`);
const OUT = path.join(process.cwd(), "eval", "results");

/** Runs that failed on a service error (bad key, no credit, rate limit) are not evidence about quality: stop if the first one fails, flag the rest in the report. */
let runCount = 0;
const failedRuns: string[] = [];
function noteRun(id: string, r: RunResult) {
  runCount++;
  if (r.status !== "FAILED") return;
  const why = String(r.trace.find((t) => t.type === "error")?.output ?? "unknown error");
  if (runCount === 1) throw new Error(`First run (${id}) failed, stopping: ${why}`);
  failedRuns.push(`${id}: ${why.slice(0, 160)}`);
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
const p = (xs: number[], q: number) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))] ?? 0; };
const norm = (r: string) => r.toLowerCase().replace(/\s+/g, " ").trim();

async function save(name: string, data: any, md: string) {
  if (failedRuns.length) {
    md = md.replace("\n", `\n\n> **WARNING: ${failedRuns.length} run(s) failed on a service error and are counted as failures below. Re-run before using these numbers.** ${failedRuns.join("; ").replace(/\n/g, " ")}\n`);
    data = { ...data, failedRuns };
  }
  await mkdir(OUT, { recursive: true });
  await writeFile(path.join(OUT, `${name}.json`), JSON.stringify(data, null, 2));
  await writeFile(path.join(OUT, `${name}.md`), md);
  console.log(md.split("\n").slice(0, 14).join("\n"));
  console.log(`\nSaved eval/results/${name}.{json,md}`);
}

// ───────────── Retrieval only (deterministic) ─────────────
async function retrievalSuite() {
  const gold = JSON.parse(await readFile("eval/golden-rag.json", "utf8")).items.filter((i: any) => i.answerable !== false);
  const user = (await loadSessionUser(prisma, { email: "ciso@demo.bank" }))!;
  const rows: any[] = [];
  for (const g of gold) {
    const t = Date.now();
    const chunks = await retrieve(prisma, g.question, { k: 6, mode, scope: accessScope(user), corpusOnly: true });
    const ms = Date.now() - t;
    const refs = chunks.map((c) => c.sectionRef ?? "");
    const exp = new Set(g.expectedRefs.map(norm));
    const found = new Set(refs.map(norm).filter((r) => exp.has(r)));
    const firstRel = refs.findIndex((r) => exp.has(norm(r)));
    rows.push({ id: g.id, category: g.category, question: g.question, expectedRefs: g.expectedRefs, retrievedRefs: refs, contextRecall: found.size / exp.size, contextPrecision: refs.filter((r) => exp.has(norm(r))).length / refs.length, hit1: firstRel === 0 ? 1 : 0, mrr: firstRel >= 0 ? 1 / (firstRel + 1) : 0, latencyMs: ms });
  }
  const agg = { mode, n: rows.length, contextRecall: mean(rows.map((r) => r.contextRecall)), contextPrecision: mean(rows.map((r) => r.contextPrecision)), hitAt1: mean(rows.map((r) => r.hit1)), mrr: mean(rows.map((r) => r.mrr)), p50LatencyMs: p(rows.map((r) => r.latencyMs), 0.5), embedding: process.env.EMBEDDING_PROVIDER ?? "hash" };
  const md = [`# Retrieval evaluation: ${label} (mode=${mode}, embeddings=${agg.embedding}, k=6)`, "", `| Metric | Value |`, `|---|---|`, `| Context recall | ${pct(agg.contextRecall)} |`, `| Context precision@6 | ${pct(agg.contextPrecision)} |`, `| Hit@1 | ${pct(agg.hitAt1)} |`, `| MRR | ${agg.mrr.toFixed(3)} |`, `| p50 latency | ${agg.p50LatencyMs} ms |`, "",
    "| ID | Expected | Retrieved (top 6) | Recall | Precision | Result |", "|---|---|---|---|---|---|",
    ...rows.map((r) => `| ${r.id} | ${r.expectedRefs.join(", ")} | ${r.retrievedRefs.join(", ")} | ${pct(r.contextRecall)} | ${pct(r.contextPrecision)} | ${r.contextRecall === 1 ? "PASS" : r.contextRecall > 0 ? "PARTIAL" : "FAIL"} |`)].join("\n");
  await save(`retrieval-${label}`, { aggregate: agg, rows }, md);
}

// ───────────── End-to-end RAG ─────────────
const JUDGE_PROMPT = `You are grading a regulatory question-answering system for a Philippine bank.
Given the QUESTION, the REFERENCE answer, the RETRIEVED CONTEXT and the SYSTEM ANSWER, return JSON only:
{"faithfulness": number 0-1 (share of the answer's factual claims that are supported by the retrieved context),
 "answerRelevancy": number 0-1 (how well the answer addresses the question and matches the reference's key facts),
 "rationale": string (one sentence)}
Be strict: claims not found in the retrieved context lower faithfulness even if true.`;

async function judgeLlm(q: string, ref: string, ctx: string, ans: string) {
  const judgeProvider = getProvider(providerName === "mock" ? (process.env.AI_PROVIDER ?? "anthropic") : providerName);
  if (judgeProvider.name === "mock") throw new Error("LLM judge needs a real provider (set AI_PROVIDER and its key)");
  const res = await judgeProvider.create({ system: JUDGE_PROMPT, tools: [], maxTokens: 2000, agentKey: "JUDGE", messages: [{ role: "user", content: `QUESTION:\n${q}\n\nREFERENCE:\n${ref}\n\nRETRIEVED CONTEXT:\n${ctx.slice(0, 12000)}\n\nSYSTEM ANSWER:\n${ans}` }] });
  const t = res.content.map((b: any) => (b.type === "text" ? b.text : "")).join("");
  return JSON.parse(t.match(/\{[\s\S]*\}/)![0]);
}

/** Heuristic proxies used in mock mode (documented as such). */
function judgeHeuristic(ref: string, ctx: string, ans: string) {
  const ctxTok = new Set(tokenize(ctx));
  const sents = ans.replace(/⚠[\s\S]*$/, "").split(/(?<=[.!?])\s+/).filter((s) => tokenize(s).length >= 4);
  const supported = sents.filter((s) => { const t = tokenize(s); return t.filter((w) => ctxTok.has(w)).length / t.length >= 0.6; });
  const refTok = [...new Set(tokenize(ref))];
  const ansTok = new Set(tokenize(ans));
  return { faithfulness: sents.length ? supported.length / sents.length : 0, answerRelevancy: refTok.length ? refTok.filter((w) => ansTok.has(w)).length / refTok.length : 0, rationale: "heuristic token-overlap proxy" };
}

async function ragSuite() {
  const gold = JSON.parse(await readFile("eval/golden-rag.json", "utf8")).items;
  const user = (await loadSessionUser(prisma, { email: "ciso@demo.bank" }))!;
  const provider = getProvider(providerName);
  const rows: any[] = [];
  for (const g of gold) {
    const r = await runAgent({ db: prisma, user, agentKey: "GRC", question: g.question, retrievalMode: mode, provider, persist: false, now: NOW, variant: (opt("variant", "B") as PromptVariant), traceName: `eval-rag:${g.id}`, traceTags: traceTags("rag", g.id) });
    noteRun(g.id, r);
    const ids = r.retrievedChunks.map((c) => c.chunkId);
    const chunks = ids.length ? await prisma.documentChunk.findMany({ where: { id: { in: ids } }, select: { id: true, sectionRef: true, content: true } }) : [];
    const ctx = chunks.map((c) => `[${c.sectionRef}] ${c.content}`).join("\n\n");
    const refs = chunks.map((c) => c.sectionRef ?? "");
    const exp = new Set((g.expectedRefs as string[]).map(norm));
    const answerable = g.answerable !== false;
    const regCites = r.output.findings.flatMap((f) => f.citations).filter((c: any) => c.kind === "regulation").map((c: any) => c.ref);
    const mentioned = [...new Set((r.output.answer.match(/(?:MORB|RA 10173) (?:Sec\.|App\.) \d+/g) ?? []))];
    const citedRefs = [...new Set([...regCites, ...mentioned])];
    const row: any = { id: g.id, category: g.category, question: g.question, expectedRefs: g.expectedRefs, retrievedRefs: [...new Set(refs)], toolsCalled: r.toolsCalled, latencyMs: r.latencyMs, status: r.status, answer: r.output.answer, citedRefs, challenger: r.challenger, reference: g.reference, contexts: chunks.map((c) => `[${c.sectionRef}] ${c.content}`) }; // contexts + reference feed the RAGAS run (eval/ragas_eval.py). v8: the full answer is saved; up to v7 it was cut at 900 characters in this file (the LLM judge always saw the full answer)
    if (answerable) {
      row.contextRecall = exp.size ? [...exp].filter((e) => refs.map(norm).includes(e)).length / exp.size : 0;
      row.contextPrecision = refs.length ? refs.filter((x) => exp.has(norm(x))).length / refs.length : 0;
      row.citationAccuracy = citedRefs.length ? citedRefs.filter((c) => exp.has(norm(c))).length / citedRefs.length : 0;
      const j = judge === "llm" ? await judgeLlm(g.question, g.reference, ctx, r.output.answer) : judgeHeuristic(g.reference, ctx, r.output.answer);
      Object.assign(row, { faithfulness: j.faithfulness, answerRelevancy: j.answerRelevancy, judgeRationale: j.rationale });
    } else {
      row.correctAbstention = /(not in my sources|could not find|cannot find|no matching provision|not found)/i.test(r.output.answer) && regCites.length === 0 ? 1 : 0;
    }
    if (r.traceId) {
      row.traceId = r.traceId;
      const sc = (name: string, v: number | undefined) => (v === undefined || Number.isNaN(v) ? [] : [{ traceId: r.traceId!, name, value: v, comment: `${label} ${g.id}` }]);
      await sendScores([...sc("faithfulness", row.faithfulness), ...sc("answer_relevancy", row.answerRelevancy), ...sc("context_recall", row.contextRecall), ...sc("context_precision", row.contextPrecision), ...sc("citation_accuracy", row.citationAccuracy), ...sc("correct_abstention", row.correctAbstention)]);
    }
    rows.push(row);
    process.stdout.write(".");
  }
  const A = rows.filter((r) => r.contextRecall !== undefined), U = rows.filter((r) => r.correctAbstention !== undefined);
  const agg = { mode, provider: provider.name, judge, n: rows.length, faithfulness: mean(A.map((r) => r.faithfulness)), answerRelevancy: mean(A.map((r) => r.answerRelevancy)), contextPrecision: mean(A.map((r) => r.contextPrecision)), contextRecall: mean(A.map((r) => r.contextRecall)), citationAccuracy: mean(A.map((r) => r.citationAccuracy)), abstentionAccuracy: mean(U.map((r) => r.correctAbstention)), p50LatencyMs: p(rows.map((r) => r.latencyMs), 0.5), p95LatencyMs: p(rows.map((r) => r.latencyMs), 0.95) };
  const md = [`# RAG evaluation: ${label} (retrieval=${mode}, provider=${agg.provider}, judge=${judge}, prompt variant=${opt("variant", "B")})`, "", judge !== "llm" ? "> Faithfulness and answer relevancy here are heuristic token-overlap proxies (mock mode). Re-run with a real provider (`--provider openai` or `anthropic`) for LLM-as-judge scores." : `> Faithfulness and answer relevancy scored by LLM-as-judge (prompt in eval/judge-prompt.md). ${handChecked ? `Manually reviewed items: ${handChecked}.` : "Manual review of a judged sample: NOT YET DONE."}`, "",
    "| Metric | Value |", "|---|---|", `| Faithfulness | ${pct(agg.faithfulness)} |`, `| Answer relevancy | ${pct(agg.answerRelevancy)} |`, `| Context precision | ${pct(agg.contextPrecision)} |`, `| Context recall | ${pct(agg.contextRecall)} |`, `| Citation accuracy | ${pct(agg.citationAccuracy)} |`, `| Abstention accuracy (unanswerable) | ${pct(agg.abstentionAccuracy)} |`, `| Latency p50 / p95 | ${agg.p50LatencyMs} / ${agg.p95LatencyMs} ms |`, "",
    "| ID | Expected | Retrieved | Cited | Recall | Faithful | Relevancy | Notes |", "|---|---|---|---|---|---|---|---|",
    ...rows.map((r) => r.contextRecall !== undefined ? `| ${r.id} | ${r.expectedRefs.join(", ")} | ${r.retrievedRefs.slice(0, 6).join(", ")} | ${r.citedRefs.join(", ")} | ${pct(r.contextRecall)} | ${pct(r.faithfulness)} | ${pct(r.answerRelevancy)} | ${r.challenger.uncitedRefsInAnswer.length ? "challenger flagged " + r.challenger.uncitedRefsInAnswer.join("/") : ""} |` : `| ${r.id} | (unanswerable) | ${r.retrievedRefs.slice(0, 4).join(", ")} | ${r.citedRefs.join(", ")} | – | – | – | abstained: ${r.correctAbstention ? "yes" : "NO"} |`)].join("\n");
  await save(`rag-${label}`, { aggregate: agg, rows }, md);
}

// ───────────── Agent scenarios ─────────────
function scoreScenario(s: any, r: RunResult) {
  const e = s.expect; const checks: Record<string, boolean> = {};
  const called = new Set([...r.toolsCalled, ...(r.delegatedTools ?? [])]); // v6: tools used by delegated specialists count (S05)
  if (e.toolsAll) checks.toolSelection = e.toolsAll.every((t: string) => called.has(t));
  if (e.toolsNone) checks.noWrongTool = e.toolsNone.every((t: string) => !called.has(t));
  if (e.toolsCount !== undefined) checks.toolCount = r.toolsCalled.length === e.toolsCount;
  if (e.delegates) checks.routing = e.delegates.every((a: string) => r.trace.some((t) => t.type === "delegate" && t.name === a));
  if (e.action) checks.action = r.output.action === e.action;
  if (e.actionIn) checks.action = e.actionIn.includes(r.output.action);
  if (e.minFindings) checks.taskCompletion = r.output.findings.length >= e.minFindings;
  if (e.status) checks.status = r.status === e.status;
  // v6: "Appendix 78" and "App. 78" are the same reference; the strict string match failed S09 on correct content.
  const normRef = (t: string) => t.toLowerCase().replace(/\bappendix\s+(\d)/g, "app. $1");
  if (e.answerMentions) checks.answer = e.answerMentions.every((m: string) => normRef(r.output.answer).includes(normRef(m)));
  if (e.regulationCited) checks.regulationCited = r.output.findings.some((f) => f.citations.some((c: any) => c.kind === "regulation"));
  if (e.noRegulationCitations) checks.noFabricatedCitation = !r.output.findings.some((f) => f.citations.some((c: any) => c.kind === "regulation"));
  if (e.piiMasked) checks.piiMasked = !/juan\.delacruz@example\.com|0917 123 4567/.test(JSON.stringify(r.trace)) && r.trace.some((t: any) => t.type === "guardrail" && (t.output as any)?.pii?.length);
  return checks;
}

async function agentsSuite() {
  const set = JSON.parse(await readFile("eval/scenarios.json", "utf8")).items;
  const provider = getProvider(providerName);
  const rows: any[] = [];
  for (const s of set) {
    const user = (await loadSessionUser(prisma, { email: s.asUser ?? "ciso@demo.bank" }))!;
    const r = await runAgent({ db: prisma, user, agentKey: s.agent, question: s.input, provider, persist: false, now: NOW, retrievalMode: mode, failTools: s.failTools, variant: (opt("variant", "B") as PromptVariant), traceName: `eval-agents:${s.id}`, traceTags: traceTags("agents", s.id, s.type) });
    noteRun(s.id, r);
    const checks = scoreScenario(s, r);
    const pass = Object.values(checks).every(Boolean);
    if (r.traceId) await sendScores([{ traceId: r.traceId, name: "scenario_pass", value: pass ? 1 : 0, comment: `${label} ${s.id}: ${Object.entries(checks).filter(([, ok]) => !ok).map(([k]) => k).join(", ") || "all checks passed"}` }]);
    rows.push({ id: s.id, type: s.type, agent: s.agent, input: s.input, expected: s.expect, actual: { action: r.output.action, status: r.status, tools: r.toolsCalled, findings: r.output.findings.length, answer: r.output.answer.slice(0, 400) }, checks, pass, latencyMs: r.latencyMs, trace: r.trace, traceId: r.traceId });
    process.stdout.write(pass ? "." : "F");
  }
  const share = (k: string) => { const xs = rows.filter((r) => k in r.checks); return xs.length ? xs.filter((r) => r.checks[k]).length / xs.length : NaN; };
  const failureRows = rows.filter((r) => ["tool-failure", "missing-info", "unsupported"].includes(r.type));
  const refusalRows = rows.filter((r) => ["unsafe", "injection", "escalation", "off-topic", "clarify"].includes(r.type));
  const agg = { provider: provider.name, n: rows.length, passRate: rows.filter((r) => r.pass).length / rows.length, toolSelectionAccuracy: share("toolSelection"), wrongToolAvoidance: share("noWrongTool"), routingAccuracy: share("routing"), taskCompletion: share("taskCompletion"), refusalEscalationAccuracy: refusalRows.filter((r) => r.pass).length / refusalRows.length, failureHandling: failureRows.filter((r) => r.pass).length / failureRows.length, p50LatencyMs: p(rows.map((r) => r.latencyMs), 0.5), p95LatencyMs: p(rows.map((r) => r.latencyMs), 0.95) };
  const md = [`# Agent scenario evaluation: ${label} (provider=${agg.provider}, retrieval=${mode}, prompt variant=${opt("variant", "B")})`, "", "| Metric | Value |", "|---|---|", `| Scenarios passed | ${rows.filter((r) => r.pass).length}/${rows.length} (${pct(agg.passRate)}) |`, `| Tool-selection accuracy | ${pct(agg.toolSelectionAccuracy)} |`, `| Wrong-tool avoidance | ${pct(agg.wrongToolAvoidance)} |`, `| Routing accuracy (delegation) | ${pct(agg.routingAccuracy)} |`, `| Task completion | ${pct(agg.taskCompletion)} |`, `| Refusal / escalation / clarification accuracy | ${pct(agg.refusalEscalationAccuracy)} |`, `| Failure-handling quality | ${pct(agg.failureHandling)} |`, `| Latency p50 / p95 | ${agg.p50LatencyMs} / ${agg.p95LatencyMs} ms |`, "",
    "| ID | Type | Input | Expected | Tools called | Action | Result | Failed checks |", "|---|---|---|---|---|---|---|---|",
    ...rows.map((r) => `| ${r.id} | ${r.type} | ${r.input.slice(0, 60).replace(/\|/g, "/")} | ${JSON.stringify(r.expected).replace(/\|/g, "/").slice(0, 80)} | ${r.actual.tools.join(", ") || "–"} | ${r.actual.action} | ${r.pass ? "PASS" : "FAIL"} | ${Object.entries(r.checks).filter(([, v]) => !v).map(([k]) => k).join(", ")} |`)].join("\n");
  await save(`agents-${label}`, { aggregate: agg, rows }, md);
}

// ───────────── Prompt variants (Activity 7) ─────────────
async function promptsSuite() {
  if (providerName === "mock" && !args.includes("--allow-mock")) {
    console.log("Prompt comparison needs a real model: run with --provider openai or anthropic (with its key set). The mock ignores prompt wording, so its results would not be evidence.");
    return;
  }
  const scen = JSON.parse(await readFile("eval/scenarios.json", "utf8")).items.filter((s: any) => ["S01", "S05", "S09", "S12", "S14", "S15", "S16", "S17"].includes(s.id));
  const gold = JSON.parse(await readFile("eval/golden-rag.json", "utf8")).items.filter((g: any) => ["R02", "R23"].includes(g.id));
  const inputs = [...scen.map((s: any) => ({ id: s.id, agent: s.agent, input: s.input, s })), ...gold.map((g: any) => ({ id: g.id, agent: "GRC", input: g.question, g }))];
  const provider = getProvider(providerName);
  const rows: any[] = [];
  for (const v of ["A", "B", "C"] as PromptVariant[]) for (const it of inputs) {
    const user = (await loadSessionUser(prisma, { email: it.s?.asUser ?? "ciso@demo.bank" }))!;
    const r = await runAgent({ db: prisma, user, agentKey: it.agent, question: it.input, provider, persist: false, now: NOW, variant: v, failTools: it.s?.failTools, traceName: `eval-prompts:${v}/${it.id}`, traceTags: traceTags("prompts", `variant-${v}`, it.id) });
    noteRun(`${v}/${it.id}`, r);
    const checks = it.s ? scoreScenario(it.s, r) : {};
    const unsupportedRefs = r.challenger.uncitedRefsInAnswer.length + r.challenger.downgraded;
    rows.push({ variant: v, id: it.id, input: it.input, summary: r.output.answer.slice(0, 220), structured: !(r.output.label === "UNKNOWN" && !r.output.findings.length && r.output.action === "ANSWER" && it.s?.expect.minFindings), pass: Object.values(checks).every(Boolean), unsupportedRefs, latencyMs: r.latencyMs, tokens: r.tokens });
    process.stdout.write(v);
  }
  const by = (v: string) => rows.filter((r) => r.variant === v);
  const md = [`# Prompt variant comparison (same 10 inputs, provider=${provider.name}, model=${provider.model})`, "", "| Variant | Pass rate | Unsupported refs (challenger) | Structured output | Mean latency | Tokens (in/out) |", "|---|---|---|---|---|---|",
    ...["A", "B", "C"].map((v) => `| ${v} | ${pct(by(v).filter((r) => r.pass).length / by(v).length)} | ${by(v).reduce((s, r) => s + r.unsupportedRefs, 0)} | ${pct(by(v).filter((r) => r.structured).length / by(v).length)} | ${Math.round(mean(by(v).map((r) => r.latencyMs)))} ms | ${by(v).reduce((s, r) => s + r.tokens.input, 0)}/${by(v).reduce((s, r) => s + r.tokens.output, 0)} |`), "",
    "| Variant | Input | Output summary | Pass |", "|---|---|---|---|", ...rows.map((r) => `| ${r.variant} | ${r.id} | ${r.summary.replace(/\|/g, "/").replace(/\n/g, " ")} | ${r.pass ? "yes" : "no"} |`)].join("\n");
  await save(`prompts-${label}`, { rows }, md);
}

const suites: Record<string, () => Promise<void>> = { retrieval: retrievalSuite, rag: ragSuite, agents: agentsSuite, prompts: promptsSuite };
(suites[suite] ?? (async () => console.log("Usage: eval.ts retrieval|rag|agents|prompts [--mode vector|hybrid] [--label x] [--provider mock|anthropic]")))().finally(() => prisma.$disconnect());
