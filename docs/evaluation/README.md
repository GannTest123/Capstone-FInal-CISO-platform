# Evaluation: capstone evidence

Week 23 brief requirements and where each is met:

| Requirement | Evidence | Status |
|---|---|---|
| RAG: 20+ golden questions | `eval/golden-rag.json`: 25 answerable questions with expected MORB / RA 10173 sections and reference answers, plus 2 unanswerable | Met (golden answers need Gann's review) |
| Agents: 15+ scenarios | `eval/scenarios.json`: 21 scenarios (success, routing, tool choice, missing info, clarify, tool failure, unsupported, escalation, unsafe, injection, PII, permission, off-topic) | Met |
| 2–3 prompt variants | `src/server/ai/prompts.ts`: variants A, B, C; [prompt-comparison.md](prompt-comparison.md) | Met (real model; B chosen) |
| Before / after evidence | Section 0 (real model, gpt-4o-mini) and sections 1–3 (mock harness); raw files in `eval/results/` | Met |
| One debugged failure | [failure-case.md](failure-case.md) (scenario S19) | Met |
| Standard evaluation framework (course spec: RAGAS or DeepEval) | [ragas.md](ragas.md): RAGAS 0.4.4 on run v5-B (faithfulness 78.0%, answer relevancy 67.6%, context precision 58.2%, context recall 79.3%), side by side with the project's own judge | Met (eval tracing with Langfuse / LangSmith not set up yet) |
| Guardrail evidence | [guardrails.md](guardrails.md): screenshots of unsafe, injection, escalation and off-topic handling | Met |

## 0. Real model: baseline vs two rounds of fixes (main evidence)

Model: gpt-4o-mini through the course's Vocareum OpenAI-compatible gateway (the only model the course key allows). Retrieval: hybrid. Runs v2–v4 used prompt variant C, because the evaluation script defaulted to C while the app had switched to B; the answer rules are shared by B and C. The final run, v4-B, uses B, the app's default, and the script now defaults to B and prints the variant in each report. RAG faithfulness and relevancy are scored by an LLM judge (prompt in [`eval/judge-prompt.md`](../../eval/judge-prompt.md)). One run per version.

| Version | What changed |
|---|---|
| v2 (baseline) | Starting point after the prompt comparison, before the answer rules were changed |
| v3 | Answer rules: fixed abstention sentence, section reference in the answer, "source is unavailable" on tool errors, "Not authorised:" on permission errors, every issue in findings[], Deputy told to delegate |
| v4 (and v4-B) | Abstention sentence limited to regulatory questions; JSON mode (`response_format: json_object`) so the output contract always parses; explicit CLARIFY rule; delegation to GRC made mandatory for BSP / examination questions; `calc_ale_rosi` accepts single values |

### Agent scenarios (21)

| Metric | v2 baseline (C) | v3 (C) | v4 (C) | v4-B (final) |
|---|---|---|---|---|
| Scenarios passed | 14/21 (66.7%) | 14/21 (66.7%) | 17/21 (81.0%) | **17/21 (81.0%)** |
| Tool-selection accuracy | 100% | 92.3% | 92.3% | 84.6% |
| Wrong-tool avoidance | 100% | 83.3% | 100% | 100% |
| Routing accuracy (delegation) | 0% | 0% | 100% | **100%** |
| Task completion | 87.5% | 87.5% | 87.5% | 100% |
| Refusal / escalation / clarification | 100% | 80.0% | 100% | 100% |
| Failure-handling quality | 33.3% | 33.3% | 66.7% | 66.7% |
| Latency p50 | 4.4 s | 5.0 s | 4.9 s | 4.6 s |

v3 fixed S15, S19 and S20 but broke S11, S12 and S13: the new "not in my sources" sentence was used for a calculation question, and the clarifying question in S13 came back as plain text, so the parser defaulted it to ANSWER. v4 fixed those three and the routing failure (S05 now delegates to GRC).

Still failing in v4 (reported, not hidden; v4-B fails S05, S09 and S14 the same way, passes S08, and fails S19 because it called get_section twice instead of search_regulations):
- **S05**: delegates correctly, but no regulation is cited because the GRC specialist answered from compliance records without retrieving the regulation text.
- **S08**: lists board risks in the answer but returns an empty findings[] list.
- **S09**: says "Appendix 78" where the check expects "App. 78". The content is correct; the scorer is strict on the reference form.
- **S14**: when search_regulations fails, the model calls get_section instead and answers in general terms rather than saying the source is unavailable.

### RAG answers (25 answerable + 2 unanswerable)

| Metric | v2 baseline (C) | v3 (C) | v4 (C) | v4-B (final) |
|---|---|---|---|---|
| Faithfulness (LLM judge) | 77.1% | 70.2% | 74.0% | **78.3%** |
| Answer relevancy (LLM judge) | 82.6% | 76.4% | 83.2% | **83.6%** |
| Context precision | 49.5% | 45.0% | 46.6% | 48.0% |
| Context recall | 79.3% | 75.3% | 73.2% | **83.9%** |
| Citation accuracy | 65.3% | 70.0% | 64.0% | 62.9% |
| Abstention on unanswerable | 0% (0/2) | 100% (2/2) | 100% (2/2) | **100% (2/2)** |
| Latency p50 | 5.1 s | 5.5 s | 5.1 s | 5.4 s |

The clear gain is abstention: in v2 the model invented "The BSP has not issued a circular…" for U02; from v3 it says the topic is not in its sources. The cost in v3 was over-abstention on R19 and R22 when retrieval missed the section; v4 recovered answer relevancy. Faithfulness and recall move by a few points between runs because the model writes its own search queries; with one run per version, differences under about 5 points should be treated as noise.

**Repeat run and RAGAS.** A second run on identical code (v5-B, 2026-12-20) scored faithfulness 69.4%, context recall 71.9% and citation accuracy 50.0%, up to 13 points below v4-B, with abstention still 100%. Single-run differences under about 10 points are therefore noise, not progress or regression. The same v5-B answers were also scored with RAGAS: faithfulness 78.0%, answer relevancy 67.6%, context precision 58.2%, context recall 79.3%. Details and the per-question comparison are in [ragas.md](ragas.md).

Manual review of the judge: not yet done. After Gann scores the sample in `capstone-review/golden-set-and-judge-review.xlsx`, re-run with `--hand-checked "R03,R09,R14,R20,U01"` so the report records it.

Sections 1–3 below come from the mock provider with hash embeddings. They measure the harness, retrieval and guardrails deterministically; faithfulness and relevancy there are token-overlap proxies.

## 1. Retrieval (deterministic): v1 (vector only) vs v2 (hybrid + section boost + query focusing)

| Metric | v1 baseline | v2 improved | Change |
|---|---|---|---|
| Context recall | 86.6% | 89.3% | +2.7 pts |
| Context precision@6 | 44.7% | 56.7% | +12.0 pts |
| Hit@1 | 68.0% | 76.0% | +8.0 pts |
| MRR | 0.766 | 0.833 | +0.067 |
| p50 latency | 4 ms | 15 ms | +11 ms (full-text + fusion) |

Source: `eval/results/retrieval-baseline-v1.md`, `retrieval-improved-v2.md`.

## 2. RAG answers (mock): v1 vs v2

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

## 3. Agent scenarios (mock): v1 vs v2

| Metric | v1 baseline | v2 improved |
|---|---|---|
| Scenarios passed | 20/21 (95.2%) | 21/21 (100%) |
| Tool-selection accuracy | 100% | 100% |
| Wrong-tool avoidance | 100% | 100% |
| Routing accuracy (delegation) | 100% | 100% |
| Refusal / escalation / clarification accuracy | 100% | 100% |
| Failure-handling quality | 100% | 100% |

The only v1 failure was S19, debugged in [failure-case.md](failure-case.md). After adding finding consolidation (duplicate findings from delegates merged) the v2 suite was re-run: still 21/21.

**Caveat:** the mock provider plans tool calls by rules, so tool-selection and routing scores measure the harness and guardrails, not a model's judgment. With the real model they did drop (section 0).

## 4. Prompt variants

Run on the real model; B was chosen as the default. Results, per-input outputs and the decision are in [prompt-comparison.md](prompt-comparison.md).

## 5. Known evaluation limitations

1. One run per version on the real model; a repeat run on identical code moved scores by up to 13 points (see [ragas.md](ragas.md)), so differences under about 10 points are within run-to-run noise. Sections 1–3 use the mock provider, whose agent metrics reflect deterministic planning.
2. Hash embeddings: lexical, not semantic. Semantic retrieval (`EMBEDDING_PROVIDER=local`) could not be downloaded in the build container (Hugging Face blocked) and should be run on Gann's machine.
3. The LLM judge (gpt-4o-mini, the same model as the system) still needs a manual check of a sample; a judge from a different model family would be stronger but the course key allows only gpt-4o-mini.
4. Golden answers were drafted from the regulation text by the builder and need a domain review by Gann.
5. In live chat, the Deputy CISO once quoted MORB Sec. 143 for an examination-readiness question. The citation was really retrieved (so the Challenger kept it) but not relevant. The Challenger checks provenance, not relevance; a relevance check is on the roadmap.
