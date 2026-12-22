"use client";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bot, X, Send, Maximize2, RotateCcw } from "lucide-react";
import { askAgents, loadConversation } from "@/app/actions/agents";
import { Conversation } from "@/components/ai/conversation";
import { ASK_AGENT_EVENT } from "@/components/dash/ask-ai-button";
import { btnPrimary, input } from "@/components/ui/primitives";

type Conv = NonNullable<Awaited<ReturnType<typeof loadConversation>>>;
const FULL_PAGE = "/executive/deputy-ciso";
const KEY = "agent-fab-conversation";
const QUICK = ["What are our top ten cybersecurity gaps?", "What risks should I present to the board?", "What are our current BSP examination readiness gaps?"];

/**
 * Floating AI Deputy CISO button, shown on every page for roles with agent:use.
 * It calls the same askAgents server action as the full chat page (same guardrails,
 * rate limits, daily cap, audit log and tracing) and keeps the conversation so
 * follow-up questions have context. "Open full page" continues it on the Deputy CISO page.
 */
export function AgentFab() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [conv, setConv] = useState<Conv | null>(null);
  const [q, setQ] = useState("");
  const [state, action, pending] = useActionState(askAgents, undefined);
  const [loading, startLoad] = useTransition();
  const scrollRef = useRef<HTMLDivElement>(null);

  // Restore the panel's conversation after a reload.
  useEffect(() => {
    const id = sessionStorage.getItem(KEY);
    if (id) startLoad(async () => { const c = await loadConversation(id); if (c) setConv(c); else sessionStorage.removeItem(KEY); });
  }, []);

  // Close the panel when a link inside it (trace, citation, full page) navigates elsewhere.
  const [lastPath, setLastPath] = useState(path);
  if (path !== lastPath) { setLastPath(path); setOpen(false); }

  // After each answer, load the updated conversation.
  const [seen, setSeen] = useState(state);
  if (state !== seen) { setSeen(state); if (state?.ok) setQ(""); }
  useEffect(() => {
    if (state?.ok && state.conversationId) {
      const id = state.conversationId;
      sessionStorage.setItem(KEY, id);
      startLoad(async () => { const c = await loadConversation(id); if (c) setConv(c); });
    }
  }, [state]);

  // Other pages can open the panel with a question filled in (for example the executive briefing).
  useEffect(() => {
    const onAsk = (e: Event) => { const q = (e as CustomEvent<{ question?: string }>).detail?.question; setOpen(true); if (q) setQ(q); };
    window.addEventListener(ASK_AGENT_EVENT, onAsk);
    return () => window.removeEventListener(ASK_AGENT_EVENT, onAsk);
  }, []);

  // Keep the newest message in view without scrolling the page behind the panel.
  useEffect(() => { const el = scrollRef.current; if (open && el) el.scrollTop = el.scrollHeight; }, [open, conv, pending]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // The full Deputy CISO page already has the chat.
  if (path.startsWith(FULL_PAGE)) return null;

  const reset = () => { setConv(null); setQ(""); sessionStorage.removeItem(KEY); };

  return (
    <>
      {open && (
        <div role="dialog" aria-label="AI Deputy CISO" className="fixed bottom-24 right-5 z-40 flex max-h-[calc(100vh-12rem)] w-[min(440px,calc(100vw-2rem))] flex-col glass-solid rounded-[20px]">
          <header className="flex items-center gap-2 border-b px-3 py-2">
            <Bot className="h-4 w-4 text-ai" />
            <div className="min-w-0 flex-1">
              <h2 className="text-[14px] font-semibold">AI Deputy CISO</h2>
              <p className="truncate text-[12px] text-muted">Advisory and read-only. Findings cite records or regulation sections.</p>
            </div>
            {conv && <button type="button" onClick={reset} className="rounded p-1 text-muted hover:bg-panel-2 hover:text-fg" title="New conversation"><RotateCcw className="h-3.5 w-3.5" /></button>}
            <Link href={conv ? `${FULL_PAGE}?c=${conv.id}` : FULL_PAGE} onClick={() => setOpen(false)} className="rounded p-1 text-muted hover:bg-panel-2 hover:text-fg" title="Open full page"><Maximize2 className="h-3.5 w-3.5" /></Link>
            <button type="button" onClick={() => setOpen(false)} className="rounded p-1 text-muted hover:bg-panel-2 hover:text-fg" title="Close" aria-label="Close"><X className="h-4 w-4" /></button>
          </header>
          <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">
            {conv ? <Conversation messages={conv.messages} /> : (
              <div className="space-y-2">
                <p className="text-[13px] text-muted">{loading ? "Loading conversation…" : "Ask the Deputy CISO about risks, gaps, regulations or investments. It delegates to the GRC, Data Privacy and Third-Party reviewers and the Audit Challenger checks every citation."}</p>
                {!loading && <div className="flex flex-wrap gap-1">{QUICK.map((e) => <button type="button" key={e} onClick={() => setQ(e)} className="rounded-full border px-2 py-0.5 text-left text-[12px] text-muted hover:border-ai/50 hover:text-fg">{e}</button>)}</div>}
              </div>
            )}
            {pending && <p className="mt-2 text-[13px] text-ai">The Deputy CISO is working: retrieving evidence and calling read-only tools…</p>}
          </div>
          <form action={action} className="space-y-1 border-t p-2">
            {conv && <input type="hidden" name="conversationId" value={conv.id} />}
            <input type="hidden" name="agents" value="DEPUTY_CISO" />
            <div className="flex gap-2">
              <textarea name="question" value={q} onChange={(e) => setQ(e.target.value)} rows={2} required maxLength={4000} placeholder={conv ? "Ask a follow-up…" : "Ask the Deputy CISO…"} className={`${input} resize-none`} aria-label="Question"
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); if (q.trim().length >= 2 && !pending) (e.currentTarget.form as HTMLFormElement).requestSubmit(); } }} />
              <button className={`${btnPrimary} self-end`} disabled={pending} aria-label="Send"><Send className="h-3.5 w-3.5" /></button>
            </div>
            {state?.error && <p role="alert" className="text-[13px] text-bad">{state.error}</p>}
          </form>
        </div>
      )}
      <button type="button" onClick={() => setOpen((o) => !o)} aria-label={open ? "Close AI Deputy CISO" : "Ask the AI Deputy CISO"} aria-expanded={open} title="Ask the AI Deputy CISO"
        className="fixed bottom-5 right-5 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-[#7551FF] to-[#0075FF] text-white shadow-[0_10px_30px_rgba(0,117,255,0.45)] ring-4 ring-white/10 transition duration-200 hover:scale-105 focus:outline-none focus-visible:ring-white/40">
        {open ? <X className="h-5 w-5" /> : <Bot className="h-6 w-6" />}
      </button>
    </>
  );
}
