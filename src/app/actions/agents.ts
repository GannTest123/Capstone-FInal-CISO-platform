"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/server/db";
import { requireUser, audit } from "@/server/guard";
import { rateLimit } from "@/server/ratelimit";
import { runAgent } from "@/server/ai/orchestrator";
import { getProvider } from "@/server/ai/providers";
import { AGENTS } from "@/lib/agents";
import { maskPii } from "@/server/ai/guardrails";

const Ask = z.object({ question: z.string().trim().min(2).max(4000), agents: z.array(z.string()).min(1).max(6), conversationId: z.string().max(40).optional() });

export async function askAgents(_p: unknown, form: FormData): Promise<{ ok?: boolean; error?: string; conversationId?: string }> {
  const user = await requireUser("agent:use");
  const p = Ask.safeParse({ question: form.get("question"), agents: form.getAll("agents").map(String), conversationId: (form.get("conversationId") as string) || undefined });
  if (!p.success) return { error: "Ask a question and choose at least one agent (max 6)" };
  if (p.data.agents.some((k) => !AGENTS.some((a) => a.key === k))) return { error: "Unknown agent" };
  const rl = await rateLimit(`ai:${user.id}`, 20, 60_000);
  if (!rl.ok) return { error: `Rate limit: try again in ${Math.ceil(rl.retryAfterMs / 1000)}s` };
  // Cap on real-model runs across all users, so a public site cannot drain the AI budget.
  if (getProvider().name !== "mock") {
    const daily = await rateLimit("ai-daily", Number(process.env.AI_DAILY_LIMIT) || 200, 86_400_000, p.data.agents.length);
    if (!daily.ok) return { error: `The daily AI limit for this demo has been reached. Try again in ${Math.ceil(daily.retryAfterMs / 3_600_000)}h.` };
  }

  let conv = p.data.conversationId ? await prisma.aiConversation.findFirst({ where: { id: p.data.conversationId, userId: user.id } }) : null;
  if (!conv) conv = await prisma.aiConversation.create({ data: { userId: user.id, title: maskPii(p.data.question).masked.slice(0, 120), agentKey: p.data.agents.join(",") } });
  // Stored text is PII-masked; the agent itself also masks input at the guardrail layer.
  await prisma.aiMessage.create({ data: { conversationId: conv.id, role: "user", content: maskPii(p.data.question).masked } });

  const prior = await prisma.aiMessage.findMany({ where: { conversationId: conv.id }, orderBy: { createdAt: "asc" }, take: 12 });
  // Merge consecutive same-role turns (multi-agent replies) so roles alternate.
  const history: { role: "user" | "assistant"; content: string }[] = [];
  for (const m of prior.slice(0, -1)) {
    const role = m.role === "user" ? "user" as const : "assistant" as const;
    const last = history[history.length - 1];
    if (last && last.role === role) last.content += "\n\n" + m.content.slice(0, 1500); else history.push({ role, content: m.content.slice(0, 1500) });
  }
  if (history[0]?.role === "assistant") history.shift();

  for (const key of p.data.agents) {
    try {
      const r = await runAgent({ db: prisma, user, agentKey: key, question: p.data.question, conversationId: conv.id, history });
      await prisma.aiMessage.create({ data: { conversationId: conv.id, role: "assistant", content: r.output.answer, executionId: r.executionId, payload: { agentKey: key, output: r.output, challenger: r.challenger, toolsCalled: r.toolsCalled, status: r.status, latencyMs: r.latencyMs, costUsd: r.costUsd } as object } });
    } catch (e) {
      await prisma.aiMessage.create({ data: { conversationId: conv.id, role: "assistant", content: `The ${key} agent failed: ${(e as Error).message.slice(0, 300)}`, payload: { agentKey: key, error: true } } });
    }
  }
  await prisma.aiConversation.update({ where: { id: conv.id }, data: { updatedAt: new Date() } });
  await audit(user.id, "agent.ask", "AiConversation", conv.id, { agents: p.data.agents });
  return { ok: true, conversationId: conv.id };
}

export async function toggleSaved(form: FormData) {
  const user = await requireUser("agent:use");
  const id = z.string().max(40).parse(form.get("id"));
  const c = await prisma.aiConversation.findFirstOrThrow({ where: { id, userId: user.id } });
  await prisma.aiConversation.update({ where: { id }, data: { saved: !c.saved } });
  revalidatePath("/intelligence/agents");
}

/** Human review of an AI recommendation. Approval converts it into a remediation task. */
export async function reviewAgentFinding(_p: unknown, form: FormData) {
  const user = await requireUser("finding:write");
  const S = z.object({ id: z.string().max(40), decision: z.enum(["APPROVE", "REJECT"]), dueDays: z.coerce.number().int().min(1).max(365).default(30) });
  const p = S.safeParse(Object.fromEntries(form));
  if (!p.success) return { error: "Invalid input" };
  const f = await prisma.agentFinding.findUniqueOrThrow({ where: { id: p.data.id }, include: { agent: true } });
  if (f.approvalStatus !== "PENDING") return { error: `Already ${f.approvalStatus.toLowerCase()}` };
  if (p.data.decision === "REJECT") {
    await prisma.agentFinding.update({ where: { id: f.id }, data: { approvalStatus: "REJECTED" } });
    await audit(user.id, "agent_finding.reject", "AgentFinding", f.id);
    revalidatePath("/intelligence/agents");
    return { ok: true, message: "Rejected" };
  }
  const n = await prisma.remediationTask.count();
  const code = `TSK-${String(n + 1).padStart(3, "0")}`;
  const cites = (f.citations as { ref?: string }[] | null) ?? [];
  const findingRef = cites.map((c) => c.ref).find((r) => r && /^FND-\d+/.test(r));
  const finding = findingRef ? await prisma.finding.findUnique({ where: { code: findingRef } }) : null;
  await prisma.$transaction([
    prisma.remediationTask.create({ data: { code, title: (f.recommendation || f.title).slice(0, 200), description: `${f.detail}\nSource: ${f.agent.name} recommendation; approved by ${user.name}. Citations: ${cites.map((c) => c.ref).join(", ")}`, sourceType: "AGENT", sourceRef: f.id, findingId: finding?.id ?? null, dueDate: new Date(Date.now() + p.data.dueDays * 86400000), status: "OPEN", createdByAgent: true } }),
    prisma.agentFinding.update({ where: { id: f.id }, data: { approvalStatus: "APPROVED", taskCode: code } }),
    prisma.approvalStep.create({ data: { entityType: "AGENT_RECOMMENDATION", entityId: f.id, stage: "PENDING", approverId: user.id, decision: "APPROVE" } }),
  ]);
  await audit(user.id, "agent_finding.approve", "AgentFinding", f.id, { task: code });
  revalidatePath("/intelligence/agents");
  return { ok: true, message: `Approved; created ${code}` };
}

/** Messages of one of the caller's own conversations, for the floating agent panel. */
export async function loadConversation(id: string) {
  const user = await requireUser("agent:use");
  const cid = z.string().max(40).parse(id);
  const conv = await prisma.aiConversation.findFirst({ where: { id: cid, userId: user.id }, include: { messages: { orderBy: { createdAt: "asc" } } } });
  if (!conv) return null;
  return { id: conv.id, title: conv.title, messages: conv.messages.map((m) => ({ id: m.id, role: m.role, content: m.content, payload: m.payload, executionId: m.executionId, createdAt: m.createdAt })) };
}
