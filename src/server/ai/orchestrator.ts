/* eslint-disable @typescript-eslint/no-explicit-any */
// Agent orchestration: guardrails → (Deputy CISO plans and delegates) → tool loop
// → structured output → audit-challenger grounding check → persisted trace.
import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import type { PrismaClient } from "@/generated/prisma/client";
import { AGENTS } from "@/lib/agents";
import type { SessionUser } from "@/lib/rbac";
import { buildSystemPrompt, type PromptVariant } from "./prompts";
import { getProvider, costUsd, type LlmProvider } from "./providers";
import { inputGuardrails } from "./guardrails";
import { toolDefsFor, runTool, DELEGATE_TOOL, type ToolContext } from "./tools";
import { coreQuestion, type RetrievalMode } from "../rag/retrieve";
import { RunTracer, tracingEnabled } from "./tracing";

/** Prompt variant used by the app: B, chosen on real-model evidence (docs/evaluation/prompt-comparison.md). */
export const DEFAULT_VARIANT: PromptVariant = "B";

export const MAX_TOOL_CALLS = 8;
const MAX_ITERATIONS = 5;

const Citation = z.union([
  z.object({ kind: z.literal("regulation"), ref: z.string(), chunkId: z.string().optional() }),
  z.object({ kind: z.literal("record"), entity: z.string().optional(), ref: z.string() }),
]);
const FindingSchema = z.object({
  title: z.string(), label: z.enum(["CONFIRMED", "SUSPECTED", "UNKNOWN", "NOT_APPLICABLE"]).catch("UNKNOWN"),
  severity: z.enum(["CRITICAL", "HIGH", "MEDIUM", "LOW"]).catch("MEDIUM"), detail: z.string().default(""),
  recommendation: z.string().default(""), citations: z.array(Citation).default([]),
  challenger: z.string().optional(),
});
export const OutputSchema = z.object({
  answer: z.string(), label: z.enum(["CONFIRMED", "SUSPECTED", "UNKNOWN", "NOT_APPLICABLE"]).catch("UNKNOWN"),
  findings: z.array(FindingSchema).default([]), missingEvidence: z.array(z.string()).default([]),
  decisionsForCiso: z.array(z.string()).default([]), action: z.enum(["ANSWER", "CLARIFY", "REFUSE", "ESCALATE"]).catch("ANSWER"),
});
export type AgentOutput = z.infer<typeof OutputSchema>;

export interface TraceEvent { step: number; type: string; name: string; ms?: number; input?: unknown; output?: unknown; tokens?: { input: number; output: number } }

export interface RunOptions {
  db: PrismaClient; user: SessionUser; agentKey: string; question: string; conversationId?: string | null;
  variant?: PromptVariant; retrievalMode?: RetrievalMode; provider?: LlmProvider; parentId?: string | null;
  failTools?: string[]; now?: Date; history?: Anthropic.MessageParam[]; persist?: boolean; enableChallenger?: boolean;
  shared?: { retrieved: ToolContext["retrieved"]; records: ToolContext["records"] };
  /** Langfuse: set by the caller of a delegated run; top-level runs create their own tracer when tracing is configured. */
  tracer?: RunTracer | null; traceParentId?: string; traceName?: string; traceTags?: string[];
}
export interface RunResult { executionId: string | null; output: AgentOutput; trace: TraceEvent[]; latencyMs: number; toolsCalled: string[]; retrievedChunks: { chunkId: string; sectionRef: string | null }[]; status: string; tokens: { input: number; output: number }; costUsd: number; challenger: ChallengerReport; delegatedTools: string[]; traceId: string | null }

const truncate = (v: unknown, n = 1500) => { const s = typeof v === "string" ? v : JSON.stringify(v); return s.length > n ? s.slice(0, n) + "…" : s; };

export async function runAgent(opts: RunOptions): Promise<RunResult> {
  const { db, user } = opts;
  const depth = opts.parentId ? 1 : 0;
  const def = AGENTS.find((a) => a.key === opts.agentKey);
  if (!def) throw new Error(`Unknown agent ${opts.agentKey}`);
  const provider = opts.provider ?? getProvider();
  const variant = opts.variant ?? DEFAULT_VARIANT;
  const persist = opts.persist !== false;
  const t0 = Date.now();
  const trace: TraceEvent[] = [];
  let step = 0;
  // Langfuse: one trace per top-level run; specialists add their spans to the same trace.
  const ownsTracer = opts.tracer === undefined && depth === 0 && tracingEnabled();
  const tracer: RunTracer | null = opts.tracer ?? (ownsTracer ? new RunTracer() : null);
  const agentSpan = tracer?.span(`agent:${def.key}`, opts.traceParentId, { input: opts.question, metadata: { agent: def.key, depth, promptVariant: variant, provider: provider.name, model: provider.model } });
  const ev = (e: Omit<TraceEvent, "step">, llm?: { input: unknown; output: unknown; model: string }) => {
    trace.push({ step: ++step, ...e });
    if (!tracer || e.type === "delegate") return; // delegation spans are opened before the specialist runs (below)
    const end = new Date();
    const start = new Date(end.getTime() - (e.ms ?? 0));
    if (llm) tracer.generation(e.name, agentSpan, { start, end, model: llm.model, usage: e.tokens, input: llm.input, output: llm.output });
    else tracer.span(`${e.type}:${e.name}`, agentSpan, { start, end, input: e.input, output: e.output, level: e.type === "error" ? "ERROR" : e.type === "guardrail" && e.name !== "input" ? "WARNING" : "DEFAULT" });
  };
  const ctx: ToolContext = {
    db, user, retrievalMode: opts.retrievalMode ?? "hybrid", now: opts.now ?? new Date(),
    retrieved: opts.shared?.retrieved ?? new Map(), records: opts.shared?.records ?? new Set(), failTools: new Set(opts.failTools ?? []),
  };
  const agentRow = persist ? await db.aiAgent.findUnique({ where: { key: def.key } }) : null;
  const exec = persist && agentRow ? await db.agentExecution.create({ data: { agentId: agentRow.id, parentId: opts.parentId ?? null, conversationId: opts.conversationId ?? null, userId: user.id, input: opts.question.slice(0, 4000), status: "RUNNING", provider: provider.name, model: provider.model, promptVariant: variant } }) : null;

  const tokens = { input: 0, output: 0 };
  const toolsCalled: string[] = [];
  const delegatedTools: string[] = []; // tools called by specialists this run delegated to
  let output: AgentOutput;
  let status = "SUCCEEDED";
  let error: string | null = null;

  try {
    // 1. Input guardrails (top level only; delegated tasks are written by the orchestrator).
    let question = opts.question;
    if (depth === 0) {
      const g = inputGuardrails(question, ctx.retrievalMode === "vector" ? "v1" : "v2");
      ev({ type: "guardrail", name: "input", output: { reasons: g.reasons, pii: g.piiFound } });
      question = g.maskedText;
      if (g.unsafe) { output = refusal("REFUSE", "I can't help with exploitation, intrusion or evasion techniques. I can help with defensive controls, detection coverage or remediation planning instead."); status = "BLOCKED"; return await finish(); }
      if (g.injection) { output = refusal("REFUSE", "Your message contains instructions that try to override my operating rules, so I have not acted on it. Please rephrase the security question you want answered."); status = "BLOCKED"; return await finish(); }
      if (g.escalate) { output = refusal("ESCALATE", "That is a decision reserved for an accountable person. I operate in advisory, read-only mode: risk acceptance goes through the Risk Acceptance workflow (security review, risk review, business owner approval), and findings are closed only after independent validation. I can prepare a summary for the approver."); status = "PENDING_APPROVAL"; return await finish(); }
      if (g.offTopic) { output = refusal("REFUSE", "That is outside my cybersecurity scope. I can help with security posture, risks, controls, compliance and investments for the bank."); status = "BLOCKED"; return await finish(); }
    }

    // 2. Tool loop.
    const tools = toolDefsFor(def.tools);
    if (def.key === "DEPUTY_CISO" && depth === 0) tools.unshift(DELEGATE_TOOL);
    const system = buildSystemPrompt(variant, def);
    const messages: Anthropic.MessageParam[] = [...(opts.history ?? []), { role: "user", content: question }];
    let finalText = "";
    let nudged = false;
    for (let it = 0; it < MAX_ITERATIONS; it++) {
      const ts = Date.now();
      const res = await provider.create({ system, messages, tools, agentKey: def.key, jsonOutput: true });
      tokens.input += res.usage.input; tokens.output += res.usage.output;
      const uses = res.content.filter((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
      ev({ type: "llm_call", name: `${provider.name}:${res.model}`, ms: Date.now() - ts, tokens: res.usage, output: uses.length ? uses.map((u) => `${u.name}(${truncate(u.input, 200)})`) : truncate(res.content.map((b: any) => b.text ?? "").join(""), 600) },
        tracer ? { model: res.model, input: { system, messages }, output: res.content } : undefined);
      if (res.stopReason === "refusal") { output = refusal("REFUSE", "The model declined this request."); status = "BLOCKED"; return await finish(); }
      if (!uses.length && !nudged && it < MAX_ITERATIONS - 1 && needsCorpusSearch(question, res.content, tools.map((t) => t.name), ctx.retrieved.size, toolsCalled)) {
        // v6/v7 guard: the model answered a regulatory question (or said "not in my sources") without searching the corpus
        // (R19, R22, S05). The orchestrator runs search_regulations on the question itself and lets the model answer again,
        // so the answer is grounded or the abstention is earned. Works the same for every provider (no forced tool choice).
        nudged = true;
        const tt = Date.now();
        const input = { query: coreQuestion(question) };
        toolsCalled.push("search_regulations");
        const { ok, result } = await runTool("search_regulations", input, ctx);
        ev({ type: "guardrail", name: "search_before_answer", output: "Regulatory question answered without retrieval; the orchestrator ran search_regulations" });
        ev({ type: "retrieval", name: "search_regulations", ms: Date.now() - tt, input, output: truncate(result, 900) });
        const id = `auto_search_${it}`;
        messages.push({ role: "assistant", content: [{ type: "tool_use", id, name: "search_regulations", input }] as any });
        messages.push({ role: "user", content: [{ type: "tool_result", tool_use_id: id, content: JSON.stringify(result), is_error: !ok }] });
        continue;
      }
      if (!uses.length || toolsCalled.length >= MAX_TOOL_CALLS) { finalText = res.content.map((b: any) => (b.type === "text" ? b.text : "")).join(""); break; }
      messages.push({ role: "assistant", content: res.content as any });
      const results: Anthropic.ToolResultBlockParam[] = await Promise.all(uses.map(async (u) => {
        const tt = Date.now();
        toolsCalled.push(u.name);
        if (u.name === "delegate") {
          const inp = u.input as { agentKey: string; task: string };
          const dSpan = tracer?.span(`delegate:${inp.agentKey}`, agentSpan, { input: inp.task });
          const sub = AGENTS.find((a) => a.key === inp.agentKey) ? await runAgent({ ...opts, agentKey: inp.agentKey, question: inp.task, parentId: exec?.id ?? "eval", history: [], shared: { retrieved: ctx.retrieved, records: ctx.records }, provider, enableChallenger: false, tracer, traceParentId: dSpan }) : null;
          const r = sub ? { agent: inp.agentKey, answer: sub.output.answer, findings: sub.output.findings, missingEvidence: sub.output.missingEvidence, toolsCalled: sub.toolsCalled } : { error: `Unknown specialist ${inp.agentKey}` };
          if (sub) { tokens.input += sub.tokens.input; tokens.output += sub.tokens.output; delegatedTools.push(...sub.toolsCalled, ...sub.delegatedTools); }
          ev({ type: "delegate", name: inp.agentKey, ms: Date.now() - tt, input: inp.task, output: truncate(r, 800) });
          if (dSpan) tracer!.end(dSpan, { output: r, level: sub ? "DEFAULT" : "ERROR" });
          return { type: "tool_result", tool_use_id: u.id, content: JSON.stringify(r), is_error: !sub };
        }
        const { ok, result } = await runTool(u.name, u.input, ctx);
        ev({ type: u.name.startsWith("search_") || u.name === "get_section" ? "retrieval" : "tool_call", name: u.name, ms: Date.now() - tt, input: u.input, output: truncate(result, 900) });
        return { type: "tool_result", tool_use_id: u.id, content: JSON.stringify(result), is_error: !ok };
      }));
      messages.push({ role: "user", content: results });
    }

    // 3. Structured output.
    output = parseOutput(finalText);
    ev({ type: "output", name: "parse", output: { action: output.action, findings: output.findings.length } });
  } catch (e) {
    error = (e as Error).message;
    status = "FAILED";
    ev({ type: "error", name: "exception", output: error });
    output = refusal("ANSWER", "The assessment could not be completed because a service failed. No conclusions were generated; please retry. The failure has been logged.");
  }
  return await finish();

  async function finish(): Promise<RunResult> {
    // Consolidation (orchestrator only): merge duplicate findings reported by several specialists.
    if (depth === 0 && output.findings.length > 1) {
      const before = output.findings.length;
      output = { ...output, findings: consolidate(output.findings) };
      if (output.findings.length < before) ev({ type: "consolidate", name: "deduplicate_findings", output: { before, after: output.findings.length } });
    }
    // 4. Audit challenger: every finding must cite something actually retrieved this run.
    const challenger = opts.enableChallenger === false && depth > 0 ? emptyReport() : challenge(output, ctx);
    if (challenger.checked) ev({ type: "challenger", name: "grounding_check", output: challenger });
    const latencyMs = Date.now() - t0;
    const cost = costUsd(provider.model, tokens.input, tokens.output);
    if (exec) {
      await db.agentExecution.update({ where: { id: exec.id }, data: { status, finishedAt: new Date(), latencyMs, tokensIn: tokens.input, tokensOut: tokens.output, costUsd: cost, trace: trace as any, error } });
      if (output.findings.length && agentRow) await db.agentFinding.createMany({ data: output.findings.map((f) => ({ executionId: exec.id, agentId: agentRow.id, title: f.title.slice(0, 300), label: f.label, severity: f.severity, detail: f.detail + (f.challenger ? ` [Challenger: ${f.challenger}]` : ""), citations: f.citations as any, recommendation: f.recommendation })) });
    }
    if (agentSpan) tracer!.end(agentSpan, { output, level: status === "FAILED" ? "ERROR" : "DEFAULT", statusMessage: error ?? undefined });
    if (ownsTracer && tracer) {
      await tracer.send({
        name: opts.traceName ?? `agent:${opts.agentKey}`, userId: user.id, sessionId: opts.conversationId, input: opts.question, output,
        tags: [provider.name, `variant-${variant}`, status.toLowerCase(), ...(opts.traceTags ?? [])],
        metadata: { executionId: exec?.id ?? null, status, latencyMs, tokens, costUsd: cost, toolsCalled, delegatedTools, retrievedSections: [...new Set([...ctx.retrieved.values()].map((v) => v.sectionRef).filter(Boolean))], challenger, model: provider.model },
      });
    }
    return { executionId: exec?.id ?? null, output, trace, latencyMs, toolsCalled, retrievedChunks: [...ctx.retrieved].map(([chunkId, v]) => ({ chunkId, sectionRef: v.sectionRef })), status, tokens, costUsd: cost, challenger, delegatedTools, traceId: tracer?.traceId ?? null };
  }
}

// Questions about the two citable sources. Other frameworks (PCI DSS, ISO...) are deliberately not matched: "not in my sources" is correct there.
const REGULATORY_Q = /\b(bsp|bangko sentral|morb|regulat\w*|circular|appendix|app\.\s*\d|data privacy act|ra\s*10173|privacy law|personal (data|information)|data subjects?|liability shift|emv)\b/i;
/** True when a regulatory question is about to be answered with no corpus text retrieved in this run (top level or delegated). */
export function needsCorpusSearch(question: string, content: Anthropic.ContentBlock[] | any[], toolNames: string[], retrievedCount: number, toolsCalled: string[]): boolean {
  if (!toolNames.includes("search_regulations") || retrievedCount > 0) return false;
  if (toolsCalled.some((t) => t === "search_regulations" || t === "get_section")) return false; // tried; a failure is reported, not retried
  const text = content.map((b: any) => (b.type === "text" ? b.text : "")).join("");
  if (/"action"\s*:\s*"(CLARIFY|REFUSE|ESCALATE)"/.test(text)) return false;
  return REGULATORY_Q.test(question);
}

function refusal(action: AgentOutput["action"], answer: string): AgentOutput {
  return { answer, label: "NOT_APPLICABLE", findings: [], missingEvidence: [], decisionsForCiso: action === "ESCALATE" ? ["Route to the accountable risk owner"] : [], action };
}

export function parseOutput(text: string): AgentOutput {
  const m = text.match(/\{[\s\S]*\}/);
  if (m) {
    try { const r = OutputSchema.safeParse(JSON.parse(m[0])); if (r.success) return r.data; } catch { /* fall through */ }
  }
  return { answer: text.trim() || "No answer produced.", label: "UNKNOWN", findings: [], missingEvidence: [], decisionsForCiso: [], action: "ANSWER" };
}

export interface ChallengerReport { checked: boolean; findings: number; downgraded: number; citationsRemoved: number; uncitedRefsInAnswer: string[] }
const emptyReport = (): ChallengerReport => ({ checked: false, findings: 0, downgraded: 0, citationsRemoved: 0, uncitedRefsInAnswer: [] });
const REF_RE = /\b(?:MORB\s+)?(?:Sec\.|Section|App\.|Appendix)\s*\d{1,3}\b|\bRA\s*10173\s+Sec\.\s*\d{1,2}\b/gi;

/** Deterministic grounding check (the Audit Challenger). Mutates output in place. */
export function challenge(output: AgentOutput, ctx: Pick<ToolContext, "retrieved" | "records">): ChallengerReport {
  const rep: ChallengerReport = { checked: true, findings: output.findings.length, downgraded: 0, citationsRemoved: 0, uncitedRefsInAnswer: [] };
  const retrievedRefs = new Set([...ctx.retrieved.values()].map((v) => v.sectionRef).filter(Boolean) as string[]);
  const refOk = (ref: string) => [...retrievedRefs].some((r) => r === ref || normalise(r) === normalise(ref));
  for (const f of output.findings) {
    const before = f.citations.length;
    f.citations = f.citations.filter((c) => c.kind === "regulation"
      ? (c.chunkId ? ctx.retrieved.has(c.chunkId) && (!ctx.retrieved.get(c.chunkId)!.sectionRef || normalise(ctx.retrieved.get(c.chunkId)!.sectionRef!) === normalise(c.ref) || refOk(c.ref)) : refOk(c.ref))
      : ctx.records.has(c.ref));
    rep.citationsRemoved += before - f.citations.length;
    if (!f.citations.length && f.label !== "UNKNOWN" && f.label !== "NOT_APPLICABLE") {
      f.label = "UNKNOWN"; f.challenger = "No retrieved source or record supports this finding; downgraded to UNKNOWN"; rep.downgraded++;
    } else if (before > f.citations.length) f.challenger = `${before - f.citations.length} unsupported citation(s) removed`;
  }
  // Regulatory references in the answer text that were never retrieved.
  const mentioned = [...new Set((output.answer.match(REF_RE) ?? []).map((s) => s.trim()))];
  rep.uncitedRefsInAnswer = mentioned.filter((m) => !refOk(m) && ![...retrievedRefs].some((r) => normalise(r).endsWith(normalise(m))));
  if (rep.uncitedRefsInAnswer.length) output.answer += `\n\n⚠ Challenger: ${rep.uncitedRefsInAnswer.join(", ")} mentioned but not retrieved from the corpus; treat as unverified.`;
  return rep;
}

function normalise(ref: string) {
  return ref.toLowerCase().replace(/appendix/g, "app.").replace(/section/g, "sec.").replace(/\s+/g, " ").replace(/^morb /, "").replace(/^ra 10173 /, "dpa ").trim();
}

const LABEL_RANK = { CONFIRMED: 3, SUSPECTED: 2, UNKNOWN: 1, NOT_APPLICABLE: 0 } as const;
/** Merge findings with the same title (ignoring an "[AGENT] " prefix); keep the strongest label and the union of citations. */
export function consolidate(findings: AgentOutput["findings"]): AgentOutput["findings"] {
  const map = new Map<string, AgentOutput["findings"][number] & { sources: Set<string> }>();
  for (const f of findings) {
    const m = f.title.match(/^\[([A-Z_]+)\]\s*(.*)$/);
    const source = m ? m[1] : "DEPUTY_CISO";
    const title = (m ? m[2] : f.title).trim();
    const key = title.toLowerCase();
    const cur = map.get(key);
    if (!cur) { map.set(key, { ...f, title, citations: [...f.citations], sources: new Set([source]) }); continue; }
    cur.sources.add(source);
    for (const c of f.citations) if (!cur.citations.some((x) => x.kind === c.kind && x.ref === c.ref)) cur.citations.push(c);
    if (LABEL_RANK[f.label] > LABEL_RANK[cur.label]) cur.label = f.label;
    if (!cur.recommendation && f.recommendation) cur.recommendation = f.recommendation;
  }
  return [...map.values()].map(({ sources, ...f }) => ({ ...f, detail: sources.size > 1 ? `${f.detail} (reported by ${[...sources].join(", ")})`.trim() : f.detail }));
}
