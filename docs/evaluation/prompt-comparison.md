# Prompt variant comparison (Activity 7)

**Status: not yet run.** It needs a real model (`AI_PROVIDER=openai` with `OPENAI_API_KEY`, or `AI_PROVIDER=anthropic` with `ANTHROPIC_API_KEY`). The mock provider ignores prompt wording, so running it there would produce numbers that are not evidence; the script refuses unless `--allow-mock` is passed.

## Variants (`src/server/ai/prompts.ts`)

| Variant | What it is | Hypothesis |
|---|---|---|
| A | Original broad concept prompt: "Enterprise CISO AI Command Center", 18 agents, all domains | Most fluent, but more uncited or invented references and less consistent structure |
| B | Scoped Deputy CISO role: numbers only from tools, cite chunk or record IDs, read-only, escalate consequential actions | Fewer unsupported references than A |
| C (provisional default) | B plus one worked example showing tool use, citations and evidence labels | Best grounding and abstention, slightly more tokens |

All three variants share the same JSON output schema. Scoring reads the parsed JSON, so without it A and B would fail on format alone (corrected 2026-12-20, before any real-model run).

## Method

Same 10 inputs for every variant: scenarios S01, S05, S09, S12, S14, S15, S16, S17 and golden questions R02, R23. Same model, retrieval mode (hybrid) and tools.

Metrics: scenario pass rate, unsupported references flagged by the Audit Challenger (removed citations, downgraded findings, unretrieved references in the answer), structured-output rate, mean latency, input/output tokens.

```bash
npm run eval -- prompts --provider openai --label run1
# writes eval/results/prompts-run1.md and .json
```

## Results (fill in from eval/results/prompts-run1.md)

| Variant | Pass rate | Unsupported refs | Structured output | Mean latency | Tokens in/out |
|---|---|---|---|---|---|
| A | | | | | |
| B | | | | | |
| C | | | | | |

Decision rule: keep C as default unless B matches its pass rate and unsupported-reference count with at least 15% fewer tokens.
