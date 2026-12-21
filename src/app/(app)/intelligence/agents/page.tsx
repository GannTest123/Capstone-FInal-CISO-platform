import Link from "next/link";
import { requirePage } from "@/server/guard";
import { prisma } from "@/server/db";
import { Card, PageHeader, Stat, StatGrid, Badge } from "@/components/ui/primitives";
import { FindingReview } from "@/components/ai/finding-review";
import { refHref } from "@/lib/refs";
import { can } from "@/lib/rbac";
import { fmtDateTime } from "@/lib/utils";

export default async function AgentCenter() {
  const user = await requirePage("agent:use");
  const [agents, execs, findingCounts, pending, recent] = await Promise.all([
    prisma.aiAgent.findMany({ orderBy: { ordinal: "asc" } }),
    prisma.agentExecution.groupBy({ by: ["agentId", "status"], _count: { _all: true }, _sum: { costUsd: true, tokensIn: true, tokensOut: true }, _max: { finishedAt: true } }),
    prisma.agentFinding.groupBy({ by: ["agentId", "approvalStatus"], _count: { _all: true } }),
    prisma.agentFinding.findMany({ where: { approvalStatus: "PENDING" }, include: { agent: true }, orderBy: { createdAt: "desc" }, take: 30 }),
    prisma.agentExecution.findMany({ include: { agent: true, user: true }, orderBy: { startedAt: "desc" }, take: 15 }),
  ]);
  const lastOk = await prisma.agentExecution.groupBy({ by: ["agentId"], where: { status: "SUCCEEDED" }, _max: { finishedAt: true } });
  const sum = (agentId: string | null, status?: string) => execs.filter((e) => (!agentId || e.agentId === agentId) && (!status || e.status === status)).reduce((s, e) => s + e._count._all, 0);
  const cost = (agentId: string) => execs.filter((e) => e.agentId === agentId).reduce((s, e) => s + (e._sum.costUsd ?? 0), 0);
  const fc = (agentId: string) => findingCounts.filter((f) => f.agentId === agentId).reduce((s, f) => s + f._count._all, 0);
  return (
    <div className="space-y-3">
      <PageHeader title="AI Agent Center" description="19 specialised agents coordinated by the AI Deputy CISO. Status reflects recorded execution events." actions={<Link href="/executive/deputy-ciso" className="rounded border border-ai/40 px-2 py-1 text-[13px] text-ai hover:bg-ai/10">Open the AI Deputy CISO</Link>} />
      <StatGrid>
        <Stat label="Available agents" value={agents.filter((a) => a.enabled).length} sub={`${agents.filter((a) => a.graded).length} in the evaluated core`} tone="ai" />
        <Stat label="Active now" value={sum(null, "RUNNING") + sum(null, "QUEUED")} />
        <Stat label="Completed assessments" value={sum(null, "SUCCEEDED")} tone="ok" />
        <Stat label="Pending approvals" value={pending.length} tone="warn" sub="recommendations awaiting a person" />
        <Stat label="Escalated / held" value={sum(null, "PENDING_APPROVAL")} />
        <Stat label="Failed executions" value={sum(null, "FAILED")} tone="bad" />
      </StatGrid>
      <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-4">
        {agents.map((a) => {
          const running = sum(a.id, "RUNNING") > 0, failed = sum(a.id, "FAILED"), total = sum(a.id);
          const last = lastOk.find((l) => l.agentId === a.id)?._max.finishedAt;
          return (
            <Link key={a.id} href={`/intelligence/agents/${a.key}`} className="rounded-md border bg-panel p-2.5 transition-colors hover:border-ai/50">
              <div className="flex items-center gap-1.5"><span className="font-mono text-[11px] text-muted">{String(a.ordinal).padStart(2, "0")}</span><span className="truncate text-[13.5px] font-semibold">{a.name}</span>{a.graded && <Badge value="AI" title="Evaluated capstone core" className="ml-auto" />}</div>
              <p className="mt-0.5 line-clamp-2 text-[12px] text-muted">{a.role}</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11.5px] text-muted">
                <Badge value={!a.enabled ? "DISABLED" : running ? "RUNNING" : total === 0 ? "IDLE" : failed ? "FAILED" : "ACTIVE"} />
                <span>{total} runs</span><span>{fc(a.id)} findings</span><span>${cost(a.id).toFixed(3)}</span>
              </div>
              <div className="mt-0.5 text-[11.5px] text-muted">Last success: {last ? fmtDateTime(last) : "never"}</div>
            </Link>
          );
        })}
      </div>
      <Card title="Recommendations awaiting human review" subtitle="Approving converts a recommendation into a remediation task. Agents cannot do this themselves.">
        {pending.length === 0 ? <p className="text-[13px] text-muted">Nothing pending.</p> : (
          <table className="w-full text-[13px]"><thead className="text-[11.5px] uppercase text-muted"><tr><th className="py-1 text-left">Agent</th><th className="text-left">Finding</th><th className="text-left">Evidence</th><th className="text-left">Decision</th></tr></thead>
            <tbody>{pending.map((f) => (
              <tr key={f.id} className="border-t align-top">
                <td className="py-1 pr-2">{f.agent.name}</td>
                <td className="pr-2"><div className="flex items-center gap-1"><Badge value={f.label} /><Badge value={f.severity} /></div><div className="font-medium">{f.title}</div><div className="text-muted">{f.recommendation}</div></td>
                <td className="pr-2">{((f.citations as { ref: string }[] | null) ?? []).map((c) => { const h = refHref(c.ref); return h ? <Link key={c.ref} href={h} className="mr-1 font-mono text-[11.5px] text-accent">{c.ref}</Link> : <span key={c.ref} className="mr-1 font-mono text-[11.5px]">{c.ref}</span>; })}</td>
                <td>{can(user, "finding:write") ? <FindingReview id={f.id} /> : <span className="text-muted">Requires finding:write</span>}</td>
              </tr>
            ))}</tbody></table>
        )}
      </Card>
      <Card title="Recent executions">
        <table className="w-full text-[13px]"><thead className="text-[11.5px] uppercase text-muted"><tr><th className="py-1 text-left">Started</th><th className="text-left">Agent</th><th className="text-left">Input</th><th className="text-left">Status</th><th className="text-right">Latency</th><th className="text-right">Tokens</th><th className="text-right">Cost</th></tr></thead>
          <tbody>{recent.map((e) => (
            <tr key={e.id} className="border-t"><td className="py-1 pr-2 tabular">{fmtDateTime(e.startedAt)}</td><td className="pr-2">{e.agent.name}{e.parentId ? <span className="text-muted"> (delegated)</span> : null}</td><td className="max-w-md truncate pr-2"><Link className="text-accent" href={`/intelligence/agents/executions/${e.id}`}>{e.input}</Link></td><td><Badge value={e.status} /></td><td className="tabular text-right">{e.latencyMs ?? "—"} ms</td><td className="tabular text-right">{e.tokensIn + e.tokensOut}</td><td className="tabular text-right">${e.costUsd.toFixed(4)}</td></tr>
          ))}</tbody></table>
      </Card>
    </div>
  );
}
