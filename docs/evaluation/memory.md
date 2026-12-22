# Memory and context

The AI Deputy CISO has **short-term conversation memory only**. It remembers the current conversation so that follow-up questions work, and nothing else.

## Scope and rules

| Rule | Value | Where |
|---|---|---|
| What is remembered | The messages of the current conversation (questions and the agents' answers) | `src/app/actions/agents.ts` |
| How much | The latest 12 messages, each cut to 1,500 characters | `MEMORY_MESSAGES` in `src/app/actions/agents.ts` |
| Who can see it | Only the user who owns the conversation; every load checks `userId` | `askAgents`, `loadConversation` |
| What is stored | Questions are PII-masked before they are saved (`maskPii`); answers are the structured agent output | `src/server/ai/guardrails.ts` |
| Specialists (GRC, Data Privacy, Third-Party) | Get **no** conversation history: the Deputy CISO passes each one a self-contained task | `runAgent(... history: [])` in `src/server/ai/orchestrator.ts` |
| Reset | "New conversation" in the floating panel, or "New" on the AI Deputy CISO page, starts an empty conversation | `src/components/ai/agent-fab.tsx`, `src/server/views/chat.tsx` |
| Retention | Conversations stay in the database for the user's history page until the database is reseeded; there is no cross-conversation or long-term memory, and nothing is learned from users | `AiConversation`, `AiMessage` tables |
| Response cache | Applies to first-turn questions only; follow-ups are never cached because their answer depends on the conversation | [caching.md](caching.md) |

**Fix made during the final review (22 December 2026):** the history query used to take the *oldest* 12 messages of a conversation, so a long conversation lost its most recent turns. It now takes the latest 12 (`orderBy: createdAt desc`, then reversed into time order).

## Demonstration: the same follow-up with and without memory

Real model (gpt-4o-mini), local build, synthetic data. Screenshots in [`docs/screenshots/memory/`](../screenshots/memory/).

1. **First question:** "What must we report to the BSP after a major cyber incident, and by when?"
   Answer: notify the Bangko Sentral within two hours of discovery (MORB Sec. 148). The Audit Challenger flagged a second section the model mentioned but never retrieved (MORB Sec. 173) as unverified. ([memory-1-first-answer.png](../screenshots/memory/memory-1-first-answer.png))
2. **Follow-up in the same conversation:** "Which of our vendors would that rule apply to?"
   The Deputy resolves "that rule" to the cyber-incident reporting rule from turn 1, delegates to the Third-Party reviewer and lists the bank's outsourced service providers by tier. ([memory-2-follow-up.png](../screenshots/memory/memory-2-follow-up.png))
3. **The same follow-up in a new conversation (no memory):**
   The Deputy cannot tell what "that rule" means and answers "This is not in my sources", asking for the specific provision. ([memory-3-no-context.png](../screenshots/memory/memory-3-no-context.png))

So memory changes the outcome: with the conversation, the follow-up is answered; without it, the assistant abstains instead of guessing.

**Limitation seen in the demo:** the follow-up answer lists every vendor rather than only those that host or process systems affected by a cyber incident, so a human still has to filter the list. Memory is not evaluated by the golden set or the 21 scenarios, which are single-turn.
