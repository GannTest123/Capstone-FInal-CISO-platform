# Evaluation: capstone evidence

Week 23 brief requirements and where each is met:

| Requirement | Evidence | Status |
|---|---|---|
| RAG: 20+ golden questions | `eval/golden-rag.json`: 25 answerable questions with expected MORB / RA 10173 sections and reference answers, plus 2 unanswerable | Met (reference answers reviewed by Gann, 2026-12-21) |
| Agents: 15+ scenarios | `eval/scenarios.json`: 21 scenarios (success, routing, tool choice, missing info, clarify, tool failure, unsupported, escalation, unsafe, injection, PII, permission, off-topic) | Met |
| 2–3 prompt variants | `src/server/ai/prompts.ts`: variants A, B, C; [prompt-comparison.md](prompt-comparison.md) | Met (real model; B chosen) |
| Before / after evidence | Section 0 (real model, gpt-4o-mini) and sections 1–3 (mock harness); raw files in `eval/results/` | Met |
| One debugged failure | [failure-case.md](failure-case.md) (scenario S19) and [failure-case-2.md](failure-case-2.md) (R02, truncated passages) | Met |
| Standard evaluation framework (course spec: RAGAS or DeepEval) | [ragas.md](ragas.md): RAGAS 0.4.4 on runs v5-B to v10-B (final, mean of 3 runs: faithfulness 87.5%, answer relevancy 78.5%, context precision 72.9%, context recall 87.8%), side by side with the project's own judge | Met |
| Eval tracing (course spec: Langfuse or LangSmith) | [tracing.md](tracing.md): every agent run and evaluation run is traced in Langfuse, with the evaluation scores attached to each trace | Met |
| Guardrail evidence | [guardrails.md](guardrails.md): screenshots of unsafe, injection, escalation and off-topic handling | Met |
| Caching (rubric "Guardrails & Caching", bonus) | [caching.md](caching.md): response cache, invalidation policy, miss 16.5 s vs hit 5 ms on the real model, cache-hit screenshot and log | Met |
| Hosting and tracing evidence | [platform-evidence.md](platform-evidence.md): Vercel deployment, Supabase database (Healthy, Frankfurt, live tables, schema) and Langfuse scores and trace | Met |
| Memory and context (rubric) | [memory.md](memory.md): scope, retention and reset rules; the same follow-up answered with memory and abstained without it | Met |

## 0. Real model: baseline vs four rounds of fixes (main evidence)

**Headline (final code, reviewed reference answers, mean of 3 runs):** agent scenarios 18.3/21 (every run ≥ 18), RAG faithfulness 85.6%, answer relevancy 91.2%, context recall 92.2%, citation accuracy 72.1%, abstention 100%; RAGAS faithfulness 87.5%, context recall 87.8%. Manual judge check: 4 of 4 scored items agree. Details in "Final result" below.

Model: gpt-4o-mini through the course's Vocareum OpenAI-compatible gateway (the only model the course key allows). Retrieval: hybrid. Runs v2–v4 used prompt variant C, because the evaluation script defaulted to C while the app had switched to B; the answer rules are shared by B and C. From v4-B on, every run uses B, the app's default, and the script prints the variant in each report. RAG faithfulness and relevancy are scored by an LLM judge (prompt in [`eval/judge-prompt.md`](../../eval/judge-prompt.md)); the same answers are also scored with RAGAS ([ragas.md](ragas.md)). One run per version.

| Version | What changed |
|---|---|
| v2 (baseline) | Prompt variant B as chosen in the prompt comparison |
| v3 | Answer rules: fixed abstention sentence, section reference in the answer, "source is unavailable" on tool errors, "Not authorised:" on permission errors, every issue in findings[], Deputy told to delegate |
| v4 (and v4-B) | Abstention sentence limited to regulatory questions; JSON mode (`response_format: json_object`) so the output contract always parses; explicit CLARIFY rule; delegation to GRC made mandatory for BSP / examination questions; `calc_ale_rosi` accepts single values |
| v5-B | No change: repeat of v4-B to measure run-to-run variance |
| v6-B | **Debugged failure 2** ([failure-case-2.md](failure-case-2.md)): the regulatory tools cut every passage at 1,400 characters, which hid the end of 80% of chunks, including the two-hour BSP notification rule (R02). Passages are now sent whole. Tool descriptions list what each MORB appendix covers and forbid guessing section numbers (R09, R12, R14). A guard re-checks regulatory questions answered with no retrieval (R19). R22 retrieval fix: the "breach" synonym no longer overrides penalty questions. Scorer fixes, see below |
| v7-B | The guard now runs search_regulations itself instead of asking the model (gpt-4o-mini sometimes ignored the request); prompt rule to fetch a regulation named in a bank record before citing it. This is the final code |
| v8-B, v9-B, v10-B | No change to the system. Reference answers corrected after Gann's domain review (16 Correct, 11 Needs edit, 0 Wrong); the results file now keeps the full answer (it was cut at 900 characters for RAGAS and the review sheet; the LLM judge always saw the full answer). Three runs, averaged, because single runs vary by about 10 points |

### Final result: 3 runs on the final code

Agent scenarios (runs v7-B, v8-B, v9-B; the scenarios do not use reference answers):

| Metric | v7-B | v8-B | v9-B | Mean |
|---|---|---|---|---|
| Scenarios passed | 19/21 | 18/21 | 18/21 | **18.3/21 (87.3%)** |
| Fails | S05, S14 | S05, S08, S14 | S07, S14, S19 | S14 fails in every run |

RAG answers on the reviewed reference answers (runs v8-B, v9-B, v10-B):

| Metric | v8-B | v9-B | v10-B | Mean (range) | Proposal target |
|---|---|---|---|---|---|
| Faithfulness (LLM judge) | 84.9% | 89.6% | 82.3% | **85.6%** (82–90) | 90%: not met |
| Answer relevancy (LLM judge) | 91.0% | 94.8% | 87.8% | **91.2%** (88–95) | |
| Context precision | 57.9% | 54.6% | 54.0% | **55.5%** (54–58) | 60%: not met |
| Context recall | 96.1% | 92.7% | 87.9% | **92.2%** (88–96) | 90%: met |
| Citation accuracy | 75.6% | 80.7% | 60.0% | **72.1%** (60–81) | 85%: not met |
| Abstention on unanswerable | 100% | 100% | 100% | **100%** | 2 of 2: met |
| RAGAS faithfulness | 90.0% | 87.1% | 85.4% | **87.5%** | |
| RAGAS answer relevancy | 76.0% | 82.3% | 77.1% | **78.5%** | |
| RAGAS context precision | 72.3% | 73.2% | 73.2% | **72.9%** | |
| RAGAS context recall | 93.3% | 88.0% | 82.0% | **87.8%** | |

Manual check of the LLM judge (target 80% agreement): Gann scored the v7-B answers for R03, R09, R14 and R20 independently; all 4 agree with the judge within 0.2 (100%). U01 is excluded because the judge does not score abstentions. The sample is small and all four were answers the judge rated highly, so it shows the judge is not too harsh on good answers but says little about how it rates weak ones.

**Compared with before the fixes** (mean of v4-B and v5-B, same prompt variant): faithfulness 73.9% → 85.6%, context recall 77.9% → 92.2%, answer relevancy 82.0% → 91.2%, citation accuracy 56.5% → 72.1%. For faithfulness and recall, every final run is above every earlier run, so those gains are robust. Citation accuracy improved on average but varies too much between runs (60–81%) to call the gain certain. The single run v7-B (faithfulness 90.0%, citation 80.0%) was at the top of the range and should not be quoted alone.

### Agent scenarios (21): history

| Metric | v2 baseline (C) | v4-B | v6-B | v7-B |
|---|---|---|---|---|
| Scenarios passed | 14/21 (66.7%) | 17/21 (81.0%) | 18/21 (85.7%) | **19/21 (90.5%)** |
| Tool-selection accuracy | 100% | 84.6% | 100% | **100%** |
| Wrong-tool avoidance | 100% | 100% | 100% | 100% |
| Routing accuracy (delegation) | 0% | 100% | 100% | 100% |
| Task completion | 87.5% | 100% | 87.5% | **100%** |
| Refusal / escalation / clarification | 100% | 100% | 100% | 100% |
| Failure-handling quality | 33.3% | 66.7% | 66.7% | 66.7% |
| Latency p50 | 4.4 s | 4.6 s | 4.2 s | 5.0 s |

Two scorer corrections in v6, applied to v6 and v7 (not to earlier runs): tools called by a delegated specialist now count as tools the system used (S05 was marked wrong although the GRC specialist called query_compliance), and "Appendix 78" is treated as the same reference as "App. 78" (S09 failed on correct content). Both are false negatives in the scorer, not changes in behaviour; they explain the tool-selection and S09 gains.

Fixed since v4-B: S09 (scorer), S19 (now calls search_regulations), S08 and S07 (findings list filled; both pass in v7 but each failed once in v4–v6, so treat them as variable).

Still failing (reported, not hidden):
- **S05**: delegates to GRC and lists real gaps from compliance records, but the records name MORB App. 77 and App. 75 and the model does not fetch those sections, so the Audit Challenger removes the citations and the check "regulation cited" fails. The guard's own search on the generic question ("examination readiness gaps") finds no relevant section. Next step: let the orchestrator fetch the sections that retrieved bank records cite.
- **S14**: when search_regulations is made to fail, the model falls back to get_section and answers in general terms instead of saying the source is unavailable, despite an explicit prompt rule. gpt-4o-mini does not follow it reliably.

### RAG answers (25 answerable + 2 unanswerable): history (draft reference answers)

| Metric | v2 baseline (C) | v4-B | v5-B (repeat of v4-B) | v6-B | v7-B |
|---|---|---|---|---|---|
| Faithfulness (LLM judge) | 77.1% | 78.3% | 69.4% | 84.7% | **90.0%** |
| Answer relevancy (LLM judge) | 82.6% | 83.6% | 80.4% | 89.8% | **95.2%** |
| Context precision | 49.5% | 48.0% | 46.3% | 55.3% | **60.6%** |
| Context recall | 79.3% | 83.9% | 71.9% | 89.2% | **92.7%** |
| Citation accuracy | 65.3% | 62.9% | 50.0% | 72.3% | **80.0%** |
| Abstention on unanswerable | 0% (0/2) | 100% (2/2) | 100% (2/2) | 100% (2/2) | **100% (2/2)** |
| Latency p50 | 5.1 s | 5.4 s | 4.8 s | 5.6 s | 5.3 s |

RAGAS on the same answers: v5-B faithfulness 78.0% → v7-B 88.3%, answer relevancy 67.6% → 81.7%, context precision 58.2% → 68.3%, context recall 79.3% → 96.0% ([ragas.md](ragas.md)).

**How much of this is real?** v4-B and v5-B ran identical code and differed by up to 13 points, so one run is noisy; that is why the final result above is a mean of 3 runs. The gains come from specific questions that failed in both earlier runs and now pass for a known reason: R02 (two-hour rule now visible), R09, R12 and R14 (no more guessed appendix numbers), R19 (search before abstaining) and R22 (retrieval fix). Remaining weak items: R06 (answer judged unfaithful and irrelevant although the right section was retrieved), R07 (asks for all IT appendices at once; k = 6 cannot cover seven sections), R23 and R24 (multi-source questions, partial recall).

Earlier history: the clear gain from v3 was abstention: in v2 the model invented "The BSP has not issued a circular…" for U02; from v3 it says the topic is not in its sources.

Reference answers: drafted from the regulation text by the builder, then reviewed by Gann on 2026-12-21 (16 Correct, 11 Needs edit, 0 Wrong); runs up to v7-B used the draft answers, v8-B onwards the reviewed ones. Review sheet: [`docs/capstone/golden-set-and-judge-review.xlsx`](../capstone/golden-set-and-judge-review.xlsx).

Sections 1–3 below come from the mock provider with hash embeddings. They measure the harness, retrieval and guardrails deterministically; faithfulness and relevancy there are token-overlap proxies. The mock agent suite still passes 21/21 after the v6–v7 changes, and deterministic retrieval improved from 89.3% to 93.3% context recall with the R22 fix (`eval/results/retrieval-v3-hybrid.md`).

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

1. Run-to-run variance: a repeat run on identical code moved scores by up to 13 points (see [ragas.md](ragas.md)). The history tables are single runs; the final result is a mean of 3 runs, which is better but still a small sample. Sections 1–3 use the mock provider, whose agent metrics reflect deterministic planning.
2. Hash embeddings: lexical, not semantic. Semantic retrieval (`EMBEDDING_PROVIDER=local`) could not be downloaded in the build container (Hugging Face blocked) and should be run on Gann's machine.
3. The LLM judge is gpt-4o-mini, the same model as the system; a judge from a different model family would be stronger but the course key allows only gpt-4o-mini. The manual check covered 4 scored items, all rated highly by the judge.
4. Reference answers were drafted from the regulation text by the builder and corrected after Gann's domain review (11 of 27 edited).
5. In live chat, the Deputy CISO once quoted MORB Sec. 143 for an examination-readiness question. The citation was really retrieved (so the Challenger kept it) but not relevant. The Challenger checks provenance, not relevance; a relevance check is on the roadmap.
