# Response caching

The AI Deputy CISO caches the final answer to **first-turn questions**. Asking the same question again (by the same kind of user, before the data changes) returns the stored answer in milliseconds instead of re-running the agents, and costs nothing.

## Design

| Item | Choice | Code |
|---|---|---|
| What is cached | The final structured answer of a first-turn question, only when the run **SUCCEEDED** (blocked, failed or escalated runs are never stored) | `src/server/ai/cache.ts`, `askAgents` in `src/app/actions/agents.ts` |
| Not cached | Follow-up questions: their answer depends on the conversation ([memory.md](memory.md)) | `history.length === 0` check |
| Key | SHA-256 of: agent, normalised PII-masked question (lower case, spacing and trailing punctuation removed), the user's access scope (role, department, permissions), provider, model, prompt variant and number of corpus passages | `cacheKey()` |
| Storage | `AiResponseCache` table in Postgres, so the cache works across Vercel's serverless instances; row level security on, like every table | `prisma/migrations/20261222080000_response_cache` |
| Evidence kept | The entry points to the execution that produced the answer, so "trace" on a cached answer opens the original run | `executionId` |
| Shown to the user | A **CACHED** badge, the cache latency and the original latency ("6 ms (was 34172 ms)"), cost $0.0000 | `src/components/ai/conversation.tsx` |
| Logged | A structured `ai.cache_hit` log line (agent, latency, original latency and cost, hit count, source execution) and `cacheHits` in the `agent.ask` audit entry | `askAgents` |

### Invalidation policy

An entry is used only if **all** of these hold:

1. **Age:** younger than `AI_CACHE_TTL_HOURS` (default 24 hours). `AI_CACHE_TTL_HOURS=0` turns the cache off.
2. **No data change since it was stored:** every write in the app calls `audit()`. If any audit entry other than an agent question or a sign-in is newer than the cache entry, the entry is deleted and the question runs again. So an answer never quotes a risk, finding or vendor record that has since changed.
3. **Same model, prompt and corpus:** these are part of the key, so switching the model, the prompt variant or re-ingesting the regulations starts fresh entries.
4. **Same access scope:** part of the key, so a user never receives an answer built from records their role cannot see.

Expired entries are deleted whenever a new entry is stored. Known gap: the background jobs (`npm run jobs`) write KPI snapshots without an audit entry; the 24-hour limit bounds how stale an answer can be after such a job.

## Measured impact

`npx tsx scripts/cache-check.ts` (real model gpt-4o-mini, local database, 22 December 2026). Each question runs once with an empty cache (miss: key, lookup, full agent run, store) and is then asked three more times, as typed, in upper case and with extra spaces (hit). Raw results: [`eval/results/cache-openai.json`](../../eval/results/cache-openai.json).

| # | Question | Miss (ms) | Hit, median of 3 (ms) | Cost saved per hit | Same answer |
|---|---|---|---|---|---|
| 1 | A vendor that hosts our mobile banking app reported a cyber incident… what must we report to the BSP, and by when? | 18,819 | 6 | $0.0034 | yes |
| 2 | What are our top ten cybersecurity gaps? | 26,383 | 6 | $0.0017 | yes |
| 3 | What risks should I present to the board? | 12,630 | 5 | $0.0014 | yes |
| 4 | What does the Data Privacy Act require when personal data is breached? | 4,319 | 4 | $0.0012 | yes |
| 5 | Which of our vendors handle personal data, and what must their contracts include? | 20,524 | 5 | $0.0033 | yes |
| | **Mean** | **16,535** | **5** | **$0.0022** | |

**Invalidation check (same run):** question 1 hit before a synthetic audited data change, and missed after it.

**Interpretation.** A hit removes the whole model and tool loop, so latency drops from seconds to milliseconds and the model cost of that answer is zero. On the hosted site a hit also pays one database round trip from Vercel to Supabase, so expect tens of milliseconds there instead of 5 ms. The saving per hit is small in dollars (about $0.002 on gpt-4o-mini) but matters for the public demo: hits do not use the model, so repeated demo questions stay fast. The daily AI cap is checked before the cache, so hits still count towards it, which is the conservative choice.

**In the app:** the same first-turn question asked in two new conversations. First run 34,172 ms ([cache-1-miss.png](../screenshots/caching/cache-1-miss.png)); second run served from the cache in 6 ms with the CACHED badge and the original latency ([cache-2-hit.png](../screenshots/caching/cache-2-hit.png)); log line in [`logs/server-log-sample.jsonl`](logs/server-log-sample.jsonl).

**What caching does not do:** it does not speed up follow-ups or new questions, and it does not cache embeddings (retrieval uses local hash embeddings, which take a few milliseconds, so there is little to gain).
