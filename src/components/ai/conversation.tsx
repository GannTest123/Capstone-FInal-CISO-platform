import Link from "next/link";
import { Bot, User, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/primitives";
import { refHref } from "@/lib/refs";
import type { AgentOutput, ChallengerReport } from "@/server/ai/orchestrator";
import { AGENTS } from "@/lib/agents";

interface Msg { id: string; role: string; content: string; payload: unknown; executionId: string | null; createdAt: Date }
type Payload = { agentKey: string; output?: AgentOutput; challenger?: ChallengerReport; toolsCalled?: string[]; status?: string; latencyMs?: number; costUsd?: number; error?: boolean; cached?: boolean; cachedAt?: string; originalLatencyMs?: number | null };

function Cite({ c }: { c: { kind: string; ref: string } }) {
  const href = refHref(c.ref);
  const cls = c.kind === "regulation" ? "bg-ai/10 text-ai" : "bg-panel-2 text-accent";
  return href ? <Link href={href} className={`mr-1 inline-block rounded px-1 font-mono text-[11.5px] hover:underline ${cls}`}>{c.ref}</Link> : <span className={`mr-1 inline-block rounded px-1 font-mono text-[11.5px] ${cls}`}>{c.ref}</span>;
}

/** Shows model text with **bold** spans rendered instead of literal asterisks. React escapes the text, so no HTML is injected. */
function RichText({ text }: { text: string }) {
  return <>{text.split(/(\*\*[^*\n]+\*\*)/g).map((part, i) => (/^\*\*[^*\n]+\*\*$/.test(part) ? <strong key={i} className="font-semibold">{part.slice(2, -2)}</strong> : part))}</>;
}

function Answer({ m }: { m: Msg }) {
  const p = (m.payload ?? {}) as Payload;
  const agent = AGENTS.find((a) => a.key === p.agentKey);
  const o = p.output;
  return (
    <div className="rounded-[14px] border border-ai/25 bg-panel-2/40 p-3">
      <div className="mb-1 flex flex-wrap items-center gap-2 text-[12px] text-muted">
        <Bot className="h-3.5 w-3.5 text-ai" /><span className="font-semibold text-fg">{agent?.name ?? p.agentKey}</span>
        {o && <Badge value={o.label} />}{o && o.action !== "ANSWER" && <Badge value={o.action} />}{p.status && <Badge value={p.status} />}
        {p.toolsCalled && <span>tools: {p.toolsCalled.join(", ") || "none"}</span>}
        {p.cached && <span title={`Served from the response cache. Original run: ${p.originalLatencyMs ?? "?"} ms, cached ${p.cachedAt ? new Date(p.cachedAt).toISOString().slice(0, 16).replace("T", " ") + " UTC" : ""}`} className="rounded-full bg-info/15 px-2 py-0.5 text-[11px] font-semibold text-info">CACHED</span>}
        {p.latencyMs !== undefined && <span>{p.latencyMs} ms{p.cached && p.originalLatencyMs ? ` (was ${p.originalLatencyMs} ms)` : ""}</span>}{p.costUsd !== undefined && <span>${p.costUsd.toFixed(4)}</span>}
        {m.executionId && <Link className="text-accent" href={`/intelligence/agents/executions/${m.executionId}`}>trace</Link>}
      </div>
      <p className="whitespace-pre-line text-[13.5px] leading-relaxed"><RichText text={m.content} /></p>
      {o && o.findings.length > 0 && (
        <ul className="mt-2 space-y-1.5">
          {o.findings.map((f, i) => (
            <li key={i} className="rounded border bg-panel-2/40 p-2 text-[13px]">
              <div className="flex flex-wrap items-center gap-1.5"><Badge value={f.label} /><Badge value={f.severity} /><span className="font-medium">{f.title}</span></div>
              {f.detail && <p className="mt-0.5 text-muted">{f.detail}</p>}
              {f.recommendation && <p className="mt-0.5"><span className="text-muted">Recommendation:</span> {f.recommendation}</p>}
              <div className="mt-0.5">{f.citations.length ? f.citations.map((c, j) => <Cite key={j} c={c} />) : <span className="text-[12px] text-warn">no supporting reference: treated as UNKNOWN</span>}</div>
              {f.challenger && <p className="mt-0.5 text-[12px] text-warn">Audit Challenger: {f.challenger}</p>}
            </li>
          ))}
        </ul>
      )}
      {o && o.missingEvidence.length > 0 && <div className="mt-2 text-[13px]"><span className="font-semibold text-info">Evidence required:</span><ul className="ml-4 list-disc">{o.missingEvidence.map((e) => <li key={e}>{e}</li>)}</ul></div>}
      {o && o.decisionsForCiso.length > 0 && <div className="mt-2 text-[13px]"><span className="font-semibold text-warn">Decisions for the CISO:</span><ul className="ml-4 list-disc">{o.decisionsForCiso.map((e) => <li key={e}>{e}</li>)}</ul></div>}
      {p.challenger?.checked && <p className="mt-2 flex items-center gap-1 text-[12px] text-muted"><ShieldCheck className="h-3 w-3" />Audit Challenger checked {p.challenger.findings} findings: {p.challenger.downgraded} downgraded to UNKNOWN, {p.challenger.citationsRemoved} invalid citations removed{p.challenger.uncitedRefsInAnswer.length ? `, uncited refs in answer: ${p.challenger.uncitedRefsInAnswer.join(", ")}` : ""}.</p>}
    </div>
  );
}

/** Renders a conversation; consecutive answers from different agents to one question are shown side by side for comparison. */
export function Conversation({ messages }: { messages: Msg[] }) {
  const groups: { user: Msg; answers: Msg[] }[] = [];
  for (const m of messages) {
    if (m.role === "user") groups.push({ user: m, answers: [] });
    else groups[groups.length - 1]?.answers.push(m);
  }
  return (
    <div className="space-y-3">
      {groups.map((g) => (
        <div key={g.user.id} className="space-y-2">
          <div className="flex items-start gap-2 text-[13.5px]"><User className="mt-0.5 h-3.5 w-3.5 text-muted" /><p className="whitespace-pre-line font-medium">{g.user.content}</p></div>
          <div className={g.answers.length > 1 ? "grid gap-2 lg:grid-cols-2" : ""}>{g.answers.map((a) => <Answer key={a.id} m={a} />)}</div>
        </div>
      ))}
    </div>
  );
}
