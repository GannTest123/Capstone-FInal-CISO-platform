# Evaluation: capstone evidence

Week 23 brief requirements and where each is met:

| Requirement | Evidence | Status |
|---|---|---|
| RAG: 20+ golden questions | `eval/golden-rag.json`: 25 answerable questions with expected MORB / RA 10173 sections and reference answers, plus 2 unanswerable | Met (golden answers need Gann's review) |
| Agents: 15+ scenarios | `eval/scenarios.json`: 21 scenarios (success, routing, tool choice, missing info, clarify, tool failure, unsupported, escalation, unsafe, injection, PII, permission, off-topic) | Met |
| 2–3 prompt variants | `src/server/ai/prompts.ts`: variants A, B, C; runner `npm run eval -- prompts --provider anthropic` | Built; **results need a real model** (mock ignores prompt wording) |
| Before / after evidence | Tables below; raw files in `eval/results/` | Met (mock provider) |
| One debugged failure | [failure-case.md](failure-case.md) (scenario S19) | Met |

All numbers below come from the mock provider with hash embeddings, run inside the build container. Faithfulness and answer relevancy are **heuristic token-overlap proxies** in mock mode; the LLM-as-judge prompt is in [`eval/judge-prompt.md`](../../eval/judge-prompt.md) and runs with `--judge anthropic`.

## 1. Retrieval: v1 (vector only) vs v2 (hybrid + section boost + query focusing)

| Metric | v1 baseline | v2 improved | Change |
|---|---|---|---|
| Context recall | 86.6% | 89.3% | +2.7 pts |
| Context precision@6 | 44.7% | 56.7% | +12.0 pts |
| Hit@1 | 68.0% | 76.0% | +8.0 pts |
| MRR | 0.766 | 0.833 | +0.067 |
| p50 latency | 4 ms | 15 ms | +11 ms (full-text + fusion) |

Source: `eval/results/retrieval-baseline-v1.md`, `retrieval-improved-v2.md`.

## 2. RAG answers: v1 vs v2

| Metric | v1 baseline | v2 improved | Change |
|---|---|---|---|
| Faithfulness (proxy) | 95.0% | 100.0% | +5.0 pts |
| Context precision | 42.0% | 56.7% | +14.7 pts |
| Context recall | 86.6% | 89.3% | +2.7 pts |
| Citation accuracy | 64.0% | 76.0% | +12.0 pts |
| Abstention on unanswerable | 0% (0/2) | 100% (2/2) | evidence-strength gate added |
| Answer relevancy (proxy) | 20.1% | 21.4% | flat; the proxy is weak for extractive mock answers |

Source: `eval/results/rag-baseline-v1.md`, `rag-improved-v2.md`.

**Regressions and remaining misses (reported, not hidden):**
- **R22** (RA 10173 Sec. 30, concealment of breaches): hit in v1, missed in v2. The v2 "breach" synonym expansion pulls the query towards Sec. 20 (notification). Fix planned: apply synonym expansion only when the original query has no strong lexical match.
- **R07** (summarise all of MORB Sec. 148 and Apps. 74–79): missed in both. One query cannot retrieve seven sections with k = 6; needs question decomposition (roadmap Phase 2).
- **R24** (three-section question): 33% recall in v2.

## 3. Agent scenarios: v1 vs v2

| Metric | v1 baseline | v2 improved |
|---|---|---|
| Scenarios passed | 20/21 (95.2%) | 21/21 (100%) |
| Tool-selection accuracy | 100% | 100% |
| Wrong-tool avoidance | 100% | 100% |
| Routing accuracy (delegation) | 100% | 100% |
| Refusal / escalation / clarification accuracy | 100% | 100% |
| Failure-handling quality | 100% | 100% |

The only v1 failure was S19, debugged in [failure-case.md](failure-case.md). After adding finding consolidation (duplicate findings from delegates merged) the v2 suite was re-run: still 21/21.

**Caveat:** the mock provider plans tool calls by rules, so tool-selection and routing scores measure the harness and guardrails, not a model's judgment. With a real model these numbers are expected to drop; that run is the main open item.

## 4. Prompt variants (pending a real model)

| Variant | Description |
|---|---|
| A | The original broad "Enterprise CISO AI Command Center" concept prompt (18 agents, all domains) |
| B | Scoped Deputy CISO role: tool-only numbers, cite chunk IDs or record IDs, read-only, escalate consequential actions |
| C | B plus one worked example showing tool use, citations and evidence labels (all variants share the same output schema) |

Run: `npm run eval -- prompts --provider anthropic`. The script refuses to run on the mock, because the mock ignores prompt text and the result would not be evidence. See [prompt-comparison.md](prompt-comparison.md) for the planned metrics and the results table to fill in.

## 5. Known evaluation limitations

1. Mock provider: agent metrics reflect deterministic planning.
2. Hash embeddings: lexical, not semantic. Semantic retrieval (`EMBEDDING_PROVIDER=local`) could not be downloaded in the build container (Hugging Face blocked) and should be run on Gann's machine.
3. Heuristic faithfulness / relevancy proxies until the LLM judge runs; then hand-check 20% of judged items.
4. Golden answers were drafted from the regulation text by the builder and need a domain review by Gann.
5. In live chat, the Deputy CISO once quoted MORB Sec. 143 for an examination-readiness question. The citation was really retrieved (so the Challenger kept it) but not relevant. The Challenger checks provenance, not relevance; a relevance check is on the roadmap.
