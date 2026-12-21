# Eval tracing with Langfuse

The course specification asks for evaluation tracing (Langfuse or LangSmith). This project uses **Langfuse Cloud** (EU region, free Hobby plan).

## What is traced

Every top-level agent run becomes one Langfuse trace, in the app and in the evaluation scripts:

| Observation | What it holds |
|---|---|
| Trace | Question (PII-masked), final structured output, tags (provider, prompt variant, status), and metadata: latency, tokens, cost, tools called, retrieved sections, Audit Challenger result |
| `agent:<KEY>` span | One per agent: the Deputy CISO, and nested under it each specialist it delegated to |
| Generation | Each model call: model name, prompt (system prompt and messages), output, input and output tokens |
| `retrieval:*` / `tool_call:*` spans | Each tool call with its input and result |
| `guardrail:*` spans | Input guardrail result; the search-before-answer guard is marked WARNING when it fires |
| `challenger:grounding_check` span | Citations removed and findings downgraded by the Audit Challenger |
| `delegate:<KEY>` span | The task the Deputy CISO gave a specialist, with the specialist's run inside it |

The evaluation script (`scripts/eval.ts`) runs in the Langfuse environment `evaluation`, names traces `eval-rag:<id>`, `eval-agents:<id>` or `eval-prompts:<variant>/<id>`, tags them with `label:<run label>`, and attaches its scores to each trace:

- RAG suite: `faithfulness`, `answer_relevancy` (LLM judge), `context_recall`, `context_precision`, `citation_accuracy`, `correct_abstention`
- Agents suite: `scenario_pass` (1 or 0; the comment lists the failed checks)

The live site traces in the environment `production`, local runs in `development`.

## Setup

1. Create a Langfuse Cloud project and an API key pair (Settings → API Keys).
2. Put the keys in `.env` (local) and in the Vercel environment variables (live site):

   ```
   LANGFUSE_PUBLIC_KEY=pk-lf-...
   LANGFUSE_SECRET_KEY=sk-lf-...
   LANGFUSE_BASE_URL=https://cloud.langfuse.com
   ```

3. Check the connection: `npx tsx scripts/langfuse-check.ts` sends a test trace and reads it back.

Tracing is off when the keys are missing. `LANGFUSE_TRACING=false`, or `--no-trace` on the evaluation script, turns it off.

## Design choices

- **No SDK.** The app sends OpenTelemetry (OTLP/HTTP JSON) directly to Langfuse's `/api/public/otel/v1/traces`, and scores to `/api/public/ingestion`. Langfuse Cloud removed trace events from the older ingestion API in November 2026, so traces use the OpenTelemetry endpoint. Each run is sent after it ends, so tracing adds no latency to model or tool calls. The request is awaited with a 5-second timeout so serverless functions on Vercel do not drop it. A Langfuse failure is logged and never fails the run. Code: `src/server/ai/tracing.ts`.
- **Privacy.** Everything sent is passed through the same PII masking as the input guardrail (emails, PH mobile numbers, card numbers, TIN, SSS, account numbers), and each field is capped at 20,000 characters. The keys travel only in the request header. All bank data is synthetic.
- **Same trace as the database.** The app still stores its own trace in `AgentExecution.trace` (shown on the AI Agents page); Langfuse adds the timeline view, token and cost tracking, and the evaluation scores side by side.

## Evidence

Tests: `tests/tracing.test.ts` checks the batch structure (nesting, token usage), PII masking, that the key is not in the body, scores, and that an unreachable Langfuse does not break a run.

Connection check (2026-12-21): `scripts/langfuse-check.ts` sent a test trace to Langfuse Cloud and read it back. A run of the 21 agent scenarios on the offline mock model (label `tracing-check-mock`) then produced traces `eval-agents:S01` to `S21` in Langfuse. This run checks the tracing only; it says nothing about model quality.

Real-model run (2026-12-21, gpt-4o-mini, prompt variant B, label `v11-B-traced`): 18 of 21 scenarios passed (S05, S14 and S19 failed). All 21 traces are in Langfuse with a `scenario_pass` score matching the local result. Raw results: `eval/results/agents-v11-B-traced.json` and `.md`. This is a single run made to show the tracing; the final reported results remain the 3-run means in [README.md](README.md).
