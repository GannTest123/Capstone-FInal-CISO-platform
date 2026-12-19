import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePage } from "@/server/guard";
import { prisma } from "@/server/db";
import { Card, KV, PageHeader, Badge } from "@/components/ui/primitives";
import { fmtDateTime } from "@/lib/utils";

interface Ev { step: number; type: string; name: string; ms?: number; input?: unknown; output?: unknown; tokens?: { input: number; output: number } }

export default async function ExecutionTrace({ params }: PageProps<"/intelligence/agents/executions/[id]">) {
  const user = await requirePage("agent:use");
  const { id } = await params;
  const e = await prisma.agentExecution.findUnique({ where: { id }, include: { agent: true, user: true, findings: true } });
  // Users see their own executions; auditors and CISO-level roles (logs:read or scope:all) see all.
  if (!e || (e.userId !== user.id && !user.permissions.includes("scope:all"))) notFound();
  const children = await prisma.agentExecution.findMany({ where: { parentId: e.id }, include: { agent: true } });
  const trace = (e.trace ?? []) as unknown as Ev[];
  return (
    <div className="space-y-3">
      <PageHeader title={`Execution trace · ${e.agent.name}`} description={e.input} actions={<Badge value={e.status} />} />
      <Card title="Execution">
        <KV cols={4} items={[["Started", fmtDateTime(e.startedAt)], ["Finished", fmtDateTime(e.finishedAt)], ["Latency", `${e.latencyMs ?? "—"} ms`], ["Requested by", e.user.name], ["Provider / model", `${e.provider} / ${e.model}`], ["Prompt variant", e.promptVariant], ["Tokens in/out", `${e.tokensIn} / ${e.tokensOut}`], ["Cost", `$${e.costUsd.toFixed(5)}`], ["Parent", e.parentId ? <Link key="p" className="text-accent" href={`/intelligence/agents/executions/${e.parentId}`}>orchestrator run</Link> : "—"], ["Delegated reviews", children.map((c) => c.agent.name).join(", ") || "—"], ["Error", e.error]]} />
      </Card>
      <Card title={`Trace (${trace.length} steps)`} subtitle="Guardrails, model turns, tool calls and the Audit Challenger check, in order">
        <ol className="space-y-1">{trace.map((t) => (
          <li key={t.step} className="rounded border bg-panel-2/40 p-2 text-[12px]">
            <div className="flex items-center gap-2"><span className="font-mono text-[10.5px] text-muted">#{t.step}</span><Badge value={t.type.toUpperCase()} /><span className="font-medium">{t.name}</span>{t.ms !== undefined && <span className="text-muted">{t.ms} ms</span>}{t.tokens && <span className="text-muted">{t.tokens.input}/{t.tokens.output} tok</span>}</div>
            {t.input !== undefined && <details className="mt-1"><summary className="cursor-pointer text-[11px] text-muted">input</summary><pre className="max-h-48 overflow-auto whitespace-pre-wrap font-mono text-[10.5px]">{typeof t.input === "string" ? t.input : JSON.stringify(t.input, null, 2)}</pre></details>}
            {t.output !== undefined && <details className="mt-1"><summary className="cursor-pointer text-[11px] text-muted">output</summary><pre className="max-h-64 overflow-auto whitespace-pre-wrap font-mono text-[10.5px]">{typeof t.output === "string" ? t.output : JSON.stringify(t.output, null, 2)}</pre></details>}
          </li>
        ))}</ol>
      </Card>
    </div>
  );
}
