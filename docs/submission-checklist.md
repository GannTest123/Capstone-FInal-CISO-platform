# Week 24 submission checklist

Each item of the course's Week 24 final quality checklist, with where the evidence is.

## Application

| Item | Evidence |
|---|---|
| Core workflow works end to end | Live site; demo video 3:22–4:12; [screenshots/app](screenshots/app/) |
| LLM meaningfully integrated | gpt-4o-mini drives planning, tool calls and structured output (`src/server/ai/orchestrator.ts`) |
| Agentic capability demonstrated | Delegation, tools, RAG and self-check: README "Agentic capabilities"; [trace screenshot](screenshots/logs/02-execution-trace.png) |
| Retrieval, tools, planning, memory work | [evaluation/README.md](evaluation/README.md), [evaluation/memory.md](evaluation/memory.md) |
| Invalid inputs handled | zod validation on every server action; scenarios S12, S13 (clarify) |
| Tool and API failures do not crash | Scenario S14 (tool failure), [evaluation/failure-case.md](evaluation/failure-case.md); provider retries in `src/server/ai/providers.ts` |
| Missing information is not answered confidently | "Not in my sources" 100% on unanswerable questions; UNKNOWN labels; demo video 4:24 (ROSI without inputs) |
| Human oversight is clear | Agents are read-only; recommendations need a person's approval ([screenshots/logs/01-agent-runs.png](screenshots/logs/01-agent-runs.png)); risk acceptance and spending escalate (S16) |

## Deployment

| Item | Evidence |
|---|---|
| Deployed on a server, public URL works | https://ciso-command-center.vercel.app (Vercel + Supabase, Frankfurt); [deployment.md](deployment.md) |
| Access credentials provided | Sent with the submission, not stored in the repository |
| Stays live during grading | Free tiers; a daily Vercel cron calls `/api/health`, which keeps the Supabase database active (`vercel.json`) |
| Secrets in environment variables | `.env.example` (names only); Vercel environment variables; keys read on the server only |
| Keys and passwords not exposed | No secrets in the repository or its history; logs mask PII ([03-security.md](03-security.md)) |
| Logging, latency, error handling | Every run stored with status, latency, tokens, cost and error ([logs/agent-executions-sample.csv](evaluation/logs/agent-executions-sample.csv)); Langfuse traces and scores ([evaluation/tracing.md](evaluation/tracing.md), [platform evidence](evaluation/platform-evidence.md)); audit log ([screenshot](screenshots/logs/03-activity-log.png)) |
| Backup screenshots and logs | [screenshots/](screenshots/), [evaluation/logs/](evaluation/logs/); Vercel, Supabase and Langfuse dashboards: [evaluation/platform-evidence.md](evaluation/platform-evidence.md) |

## Evaluation and iteration

| Item | Evidence |
|---|---|
| Method matches the design | RAG metrics (faithfulness, relevancy, precision, recall, citation accuracy) and agent scenarios; LLM judge plus RAGAS ([evaluation/README.md](evaluation/README.md), [ragas.md](evaluation/ragas.md)) |
| Test set completed | 25 golden questions + 2 unanswerable (`eval/golden-rag.json`, reviewed by the author); 21 scenarios (`eval/scenarios.json`) |
| Metrics in tables, interpreted | [evaluation/README.md](evaluation/README.md), "Final result" |
| Evidence-based improvement, before and after | [evaluation/README.md](evaluation/README.md), section 0; faithfulness 73.9% → 85.6%, recall 77.9% → 92.2% |
| Failure case with root cause and proof | [evaluation/failure-case-2.md](evaluation/failure-case-2.md) (truncated passages) and [failure-case.md](evaluation/failure-case.md) |
| Prompt comparison | [evaluation/prompt-comparison.md](evaluation/prompt-comparison.md) (variants A, B, C; B chosen) |

## Repository

| Item | Evidence |
|---|---|
| Organised code, README, setup instructions | [README](../README.md): problem, solution, architecture, features, agentic capabilities, stack, setup, deployment, limitations, next steps |
| Architecture diagram | [architecture-diagram.png](architecture-diagram.png), [02-architecture.md](02-architecture.md) |
| `.env.example` | [../.env.example](../.env.example) |
| Limitations and next steps | README "Known limitations" and "Next steps"; [PROJECT_STATUS.md](../PROJECT_STATUS.md) |

## Bonus features

| Feature | Evidence |
|---|---|
| Guardrails | Input and output checks, blocked injection, refusal and escalation, BLOCKED traces, PII masking: [evaluation/guardrails.md](evaluation/guardrails.md); demo video 4:12 |
| Caching | Response cache with invalidation policy, measured latency and cost, cache-hit evidence: [evaluation/caching.md](evaluation/caching.md) |
| Fine-tuning | Not attempted: retrieval plus prompting met the use case, and the course key allows only gpt-4o-mini inference |

## Demonstration video

4:51, in the required order: problem, solution, architecture, evaluation results, walkthrough (core flow, guardrail, handled failure). Submitted with the assignment.
