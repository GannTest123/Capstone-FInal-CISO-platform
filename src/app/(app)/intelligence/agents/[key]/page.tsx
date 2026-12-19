import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePage } from "@/server/guard";
import { prisma } from "@/server/db";
import { Card, KV, PageHeader, Badge, Stat, StatGrid } from "@/components/ui/primitives";
import { ActionForm } from "@/components/ui/action-form";
import { configureAgent } from "@/app/actions/agent-config";
import { ChatWorkspace } from "@/server/views/chat";
import { buildSystemPrompt } from "@/server/ai/prompts";
import { AGENTS } from "@/lib/agents";
import { can } from "@/lib/rbac";
import { fmtDateTime } from "@/lib/utils";

export default async function AgentPage({ params, searchParams }: PageProps<"/intelligence/agents/[key]">) {
  const user = await requirePage("agent:use");
  const { key } = await params;
  const sp = await searchParams;
  const def = AGENTS.find((a) => a.key === key);
  const a = await prisma.aiAgent.findUnique({ where: { key } });
  if (!def || !a) notFound();
  const [execs, findings, agg] = await Promise.all([
    prisma.agentExecution.findMany({ where: { agentId: a.id }, orderBy: { startedAt: "desc" }, take: 20, include: { user: true } }),
    prisma.agentFinding.findMany({ where: { agentId: a.id }, orderBy: { createdAt: "desc" }, take: 20 }),
    prisma.agentExecution.aggregate({ where: { agentId: a.id }, _sum: { costUsd: true, tokensIn: true, tokensOut: true }, _count: { _all: true } }),
  ]);
  const lastOk = execs.find((e) => e.status === "SUCCEEDED");
  const perms = (a.permissions ?? {}) as Record<string, boolean>;
  return (
    <div className="space-y-3">
      <PageHeader title={a.name} description={a.role} actions={<><Badge value={a.enabled ? "ACTIVE" : "DISABLED"} />{a.graded && <Badge value="AI" title="Evaluated capstone core" />}</>} />
      <StatGrid>
        <Stat label="Executions" value={agg._count._all} />
        <Stat label="Current tasks" value={execs.filter((e) => ["RUNNING", "QUEUED"].includes(e.status)).length} />
        <Stat label="Last successful run" value={lastOk ? fmtDateTime(lastOk.finishedAt).slice(0, 16) : "never"} />
        <Stat label="Findings" value={findings.length} />
        <Stat label="Tokens (in/out)" value={`${agg._sum.tokensIn ?? 0}/${agg._sum.tokensOut ?? 0}`} />
        <Stat label="AI cost" value={`$${(agg._sum.costUsd ?? 0).toFixed(4)}`} />
      </StatGrid>
      <div className="grid gap-3 lg:grid-cols-2">
        <Card title="Profile">
          <KV cols={2} items={[
            ["Responsibilities", <ul key="r" className="ml-4 list-disc">{a.responsibilities.map((r) => <li key={r}>{r}</li>)}</ul>],
            ["Assigned knowledge sources", <ul key="k" className="ml-4 list-disc">{a.knowledgeSources.map((r) => <li key={r}>{r}</li>)}</ul>],
            ["Authorised data sources", a.dataSources.join(", ")], ["Available tools", <span key="t" className="font-mono text-[11px]">{a.tools.join(", ")}</span>],
            ["Permissions", Object.entries(perms).map(([k, v]) => `${k}: ${v ? "yes" : "no"}`).join(" · ")],
          ]} />
        </Card>
        <Card title="System instructions (prompt variant C)">
          <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded bg-panel-2 p-2 font-mono text-[10.5px]">{buildSystemPrompt("C", def)}</pre>
        </Card>
      </div>
      {can(user, "agent:configure") && (
        <Card title="Configure" subtitle="Write capabilities (infrastructure changes, approvals, closing findings, external messages, financial commitments) are fixed off.">
          <ActionForm action={configureAgent}>
            <input type="hidden" name="key" value={a.key} />
            <label className="mr-4 text-[12px]"><input type="checkbox" name="enabled" defaultChecked={a.enabled} className="mr-1" />Enabled</label>
            <label className="text-[12px]"><input type="checkbox" name="canReadRestricted" defaultChecked={!!perms.canReadRestricted} className="mr-1" />May retrieve RESTRICTED documents (still limited by the asking user&apos;s permissions)</label>
          </ActionForm>
        </Card>
      )}
      <div className="grid gap-3 lg:grid-cols-2">
        <Card title="Task history">
          <ul className="text-[12px]">{execs.map((e) => <li key={e.id} className="flex items-center gap-2 border-t py-1 first:border-0"><Badge value={e.status} /><Link href={`/intelligence/agents/executions/${e.id}`} className="min-w-0 flex-1 truncate text-accent">{e.input}</Link><span className="tabular text-muted">{fmtDateTime(e.startedAt).slice(5, 16)}</span></li>)}</ul>
          {execs.length === 0 && <p className="text-[12px] text-muted">No executions yet.</p>}
        </Card>
        <Card title="Findings and evidence references">
          <ul className="text-[12px]">{findings.map((f) => <li key={f.id} className="border-t py-1 first:border-0"><Badge value={f.label} /> <Badge value={f.approvalStatus} /> {f.title} <span className="font-mono text-[10.5px] text-muted">{((f.citations as { ref: string }[] | null) ?? []).map((c) => c.ref).join(", ")}</span></li>)}</ul>
          {findings.length === 0 && <p className="text-[12px] text-muted">No findings yet.</p>}
        </Card>
      </div>
      <h2 className="text-[13px] font-semibold">Ask {a.name}</h2>
      <ChatWorkspace user={user} base={`/intelligence/agents/${a.key}`} defaultAgents={[a.key]} conversationId={typeof sp.c === "string" ? sp.c : undefined} initialQuestion={typeof sp.q === "string" ? sp.q : undefined} />
    </div>
  );
}
