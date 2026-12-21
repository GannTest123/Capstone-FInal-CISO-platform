# Prompt variant comparison (Activity 7)

**Status: run on the real model** (gpt-4o-mini through the course's Vocareum OpenAI-compatible gateway, 2026-12-19). Raw output: `eval/results/prompts-real-run1.md` and `.json`.

## Variants (`src/server/ai/prompts.ts`)

Every variant gets the same JSON output contract (`OUTPUT_SCHEMA`), so the comparison measures the instructions, not whether the model was told the format.

| Variant | What it is | Hypothesis |
|---|---|---|
| A | Original broad concept prompt: "Enterprise CISO AI Command Center", 18 agents, all domains | Most fluent, but more uncited or invented references |
| B | Scoped role: numbers only from tools, cite chunk or record IDs, read-only, escalate consequential actions | Fewer unsupported references than A |
| C | B plus one worked example of a good answer | Better structure, slightly more tokens |

## Method

Same 10 inputs for every variant: scenarios S01, S05, S09, S12, S14, S15, S16, S17 and golden questions R02, R23. Same model, retrieval mode (hybrid) and tools. One run per variant.

Metrics: scenario pass rate, unsupported references flagged by the Audit Challenger (removed citations, downgraded findings, unretrieved references in the answer), structured-output rate, mean latency, input/output tokens.

```bash
npm run eval -- prompts --provider openai --label real-run1
```

## Results

| Variant | Pass rate | Unsupported refs | Structured output | Mean latency | Tokens in/out |
|---|---|---|---|---|---|
| A | 60% | 11 | 100% | 4,870 ms | 24,833 / 2,643 |
| **B** | 60% | **1** | 100% | **4,282 ms** | 31,089 / 2,251 |
| C | 60% | 17 | 100% | 5,310 ms | 36,716 / 2,899 |

## What each variant did on the test inputs

| Variant | Test input | Output (summary) | What improved | What worsened |
|---|---|---|---|---|
| A | R02: BSP notification deadline | "within 2 hours of discovery" (correct, MORB Sec. 148) | Shortest prompt, fewest input tokens | 11 references the Challenger could not trace to retrieved text |
| A | S15: map controls to PCI DSS 4.0 | Talked about "significant gaps" against PCI DSS, which is not in the corpus | | Answers outside its sources instead of abstaining |
| B | S15 | "PCI DSS 4.0 is not included in my available regulatory sources" | Abstains correctly; only 1 unsupported reference in 10 answers; fastest | |
| B | R02 | "within 24 hours" | | Gave the follow-up report deadline, not the 2-hour first notice |
| C | S05: BSP examination gaps | Well-structured numbered list of non-compliant obligations and overdue findings | Most readable structure | 17 unsupported references: the worked example's citations were imitated |
| C | R02 | "within 24 hours" | | Same deadline error as B; highest token use and latency |

## Decision

Decision rule set before the run: keep C unless B matches its pass rate and unsupported-reference count with at least 15% fewer tokens.

B matched C's pass rate (60%), had far fewer unsupported references (1 vs 17) and used 15.3% fewer input tokens, so **B is the default** (`orchestrator.ts`: `opts.variant ?? "B"`). C's worked example appears to make the model copy example-style citations it did not retrieve.

## Limits of this comparison

1. One run per variant with 10 inputs; the 60% pass rates do not separate the variants, so the decision rests on unsupported references and cost.
2. The R02 case showed a scorer gap: B and C answered "24 hours" (the follow-up report) instead of "2 hours" (the first notice), and the rule-based check still passed them because it checks citations and tools, not the number. The RAG evaluation's LLM judge does compare against the reference answer. Root cause found later: the search tool cut every passage at 1,400 characters, which hid the two-hour sentence ([failure-case-2.md](failure-case-2.md)); A happened to answer correctly anyway.
3. After choosing B, the shared answer rules were tightened in two rounds (see the evaluation README, section 0). Those rounds were measured on C by mistake (the script's default); later rounds (v6, v7) fixed the truncation bug and other grounding issues, and the final code on B, averaged over 3 runs, scored 18.3/21 agent scenarios, RAG faithfulness 85.6% and abstention 100% (the single run v7-B, 19/21 and 90.0%, was at the top of that range). The comparison above was run before those changes.
