import Link from "next/link";
import { prisma } from "@/server/db";
import { Card, Notice } from "@/components/ui/primitives";
import { ChatForm } from "@/components/ai/chat-form";
import { Conversation } from "@/components/ai/conversation";
import { toggleSaved } from "@/app/actions/agents";
import { AGENTS } from "@/lib/agents";
import type { SessionUser } from "@/lib/rbac";
import { getProvider } from "@/server/ai/providers";
import { cn } from "@/lib/utils";

export const EXAMPLES = [
  "What are our top ten cybersecurity gaps?", "Which critical assets have insufficient protection?", "Are we maximizing our existing security tools?",
  "Why are we missing our vulnerability remediation SLA?", "Which security investments should we prioritize?", "What are our current BSP examination readiness gaps?",
  "What security capabilities are missing from our AWS accounts?", "Which AI applications lack adequate governance?", "What risks should I present to the board?",
];

/** Chat workspace: conversation list, current conversation, and the ask form. */
export async function ChatWorkspace({ user, base, defaultAgents, conversationId, initialQuestion, multi = true }: { user: SessionUser; base: string; defaultAgents: string[]; conversationId?: string; initialQuestion?: string; multi?: boolean }) {
  const [convs, conv] = await Promise.all([
    prisma.aiConversation.findMany({ where: { userId: user.id }, orderBy: [{ saved: "desc" }, { updatedAt: "desc" }], take: 25 }),
    conversationId ? prisma.aiConversation.findFirst({ where: { id: conversationId, userId: user.id }, include: { messages: { orderBy: { createdAt: "asc" } } } }) : null,
  ]);
  const provider = getProvider();
  return (
    <div className="grid gap-3 lg:grid-cols-[240px_1fr]">
      <Card title="Conversations" actions={<Link href={base} className="text-[12px] text-accent">New</Link>} className="h-fit">
        {convs.length === 0 ? <p className="text-[12px] text-muted">No conversations yet.</p> : (
          <ul className="space-y-0.5 text-[12px]">{convs.map((c) => (
            <li key={c.id} className={cn("flex items-center gap-1 rounded px-1 py-0.5", c.id === conversationId && "bg-panel-2")}>
              <Link href={`${base}?c=${c.id}`} className="min-w-0 flex-1 truncate" title={c.title}>{c.title}</Link>
              <form action={toggleSaved}><input type="hidden" name="id" value={c.id} /><button className={cn("text-[13px]", c.saved ? "text-warn" : "text-muted hover:text-fg")} title={c.saved ? "Saved (click to unsave)" : "Save conversation"}>{c.saved ? "★" : "☆"}</button></form>
            </li>
          ))}</ul>
        )}
      </Card>
      <div className="space-y-3">
        <Notice tone="ai">Advisory, read-only agents. They cannot change infrastructure, run security tests, approve risk acceptance, close findings, send external communications or commit money. Provider: <b>{provider.name}</b>{provider.name === "mock" ? " (deterministic mock: no API key configured; answers are built from tool results, not a language model)" : ` (${provider.model})`}.</Notice>
        <Card>
          {conv ? <Conversation messages={conv.messages} /> : <p className="text-[12px] text-muted">Start a conversation. Every material finding must cite a record or a regulation section; findings without one are shown as UNKNOWN.</p>}
          <div className="mt-3 border-t pt-3">
            <ChatForm agents={AGENTS.map((a) => ({ key: a.key, name: a.name }))} defaultAgents={defaultAgents} conversationId={conv?.id} initialQuestion={initialQuestion} examples={EXAMPLES} multi={multi} />
          </div>
        </Card>
      </div>
    </div>
  );
}
