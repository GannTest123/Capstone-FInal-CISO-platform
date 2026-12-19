"use client";
import { useActionState, useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { Send } from "lucide-react";
import { askAgents } from "@/app/actions/agents";
import { btnPrimary, input } from "@/components/ui/primitives";

export function ChatForm({ agents, defaultAgents, conversationId, initialQuestion, examples = [], multi = true }: {
  agents: { key: string; name: string }[]; defaultAgents: string[]; conversationId?: string; initialQuestion?: string; examples?: string[]; multi?: boolean;
}) {
  const router = useRouter();
  const path = usePathname();
  const [state, action, pending] = useActionState(askAgents, undefined);
  const [q, setQ] = useState(initialQuestion ?? "");
  const [sel, setSel] = useState<string[]>(defaultAgents);
  // Clear the box once per new successful result (adjusting state during render, not in an effect).
  const [seen, setSeen] = useState(state);
  if (state !== seen) { setSeen(state); if (state?.ok) setQ(""); }
  useEffect(() => { if (state?.ok && state.conversationId) { router.push(`${path}?c=${state.conversationId}`); router.refresh(); } }, [state, path, router]);
  return (
    <form action={action} className="space-y-2">
      {conversationId && <input type="hidden" name="conversationId" value={conversationId} />}
      {multi && (
        <details className="rounded border bg-panel-2/40 px-2 py-1 text-[12px]" open={sel.length > 1}>
          <summary className="cursor-pointer select-none text-muted">Agents: {sel.map((k) => agents.find((a) => a.key === k)?.name).join(", ")} <span className="text-[11px]">(assign to several to compare recommendations)</span></summary>
          <div className="mt-1 grid grid-cols-2 gap-1 md:grid-cols-4">
            {agents.map((a) => <label key={a.key} className="flex items-center gap-1.5"><input type="checkbox" checked={sel.includes(a.key)} onChange={(e) => setSel(e.target.checked ? [...sel, a.key].slice(0, 6) : sel.filter((x) => x !== a.key))} />{a.name}</label>)}
          </div>
        </details>
      )}
      {sel.map((k) => <input key={k} type="hidden" name="agents" value={k} />)}
      <div className="flex gap-2">
        <textarea name="question" value={q} onChange={(e) => setQ(e.target.value)} rows={2} required maxLength={4000} placeholder="Ask a question or assign an assessment…" className={`${input} resize-y`}
          onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) (e.currentTarget.form as HTMLFormElement).requestSubmit(); }} />
        <button className={`${btnPrimary} self-end`} disabled={pending || sel.length === 0}><Send className="h-3.5 w-3.5" />{pending ? "Running…" : "Send"}</button>
      </div>
      {state?.error && <p role="alert" className="text-[12px] text-bad">{state.error}</p>}
      {pending && <p className="text-[12px] text-ai">Agents are working: retrieving evidence and calling read-only tools…</p>}
      {examples.length > 0 && !conversationId && (
        <div className="flex flex-wrap gap-1">{examples.map((e) => <button type="button" key={e} onClick={() => setQ(e)} className="rounded-full border px-2 py-0.5 text-[11px] text-muted hover:border-ai/50 hover:text-fg">{e}</button>)}</div>
      )}
    </form>
  );
}
