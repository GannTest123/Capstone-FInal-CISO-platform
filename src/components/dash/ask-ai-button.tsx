"use client";
import { Sparkles } from "lucide-react";

export const ASK_AGENT_EVENT = "agent-fab:ask";

/** Opens the floating AI Deputy CISO panel with a question filled in; the user presses Send. */
export function AskAiButton({ question, children, className }: { question: string; children: React.ReactNode; className?: string }) {
  return (
    <button type="button" onClick={() => window.dispatchEvent(new CustomEvent(ASK_AGENT_EVENT, { detail: { question } }))}
      className={className ?? "inline-flex items-center gap-1.5 rounded-[12px] bg-brand px-3 py-1.5 text-[13px] font-semibold text-white shadow-[0_4px_12px_rgba(0,117,255,0.3)] transition hover:brightness-110 active:scale-[0.98]"}>
      <Sparkles className="h-3.5 w-3.5" />{children}
    </button>
  );
}
