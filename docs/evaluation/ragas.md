# RAGAS evaluation (course spec: RAGAS or DeepEval)

The course's project specification asks for a standard evaluation framework. This page scores the RAG answers with **RAGAS 0.4.4** and puts the result next to the project's own LLM-judge scores for the **same answers**, so the two methods can be compared directly.

## Final result: before and after the fixes

RAGAS was run on `real-v5-B` (before the fixes) and on three runs of the final code with the reviewed reference answers (`real-v8-B`, `real-v9-B`, `real-v10-B`). An earlier single run on the final code with the draft reference answers (`real-v7-B`) is kept for reference. Same 25 answerable questions, same RAGAS judge (gpt-4o-mini) and embeddings.

| Metric | v5-B (before) | v7-B (draft refs) | v8-B | v9-B | v10-B | Final mean (v8–v10) |
|---|---|---|---|---|---|---|
| Faithfulness | 78.0% | 88.3% | 90.0% | 87.1% | 85.4% | **87.5%** |
| Answer relevancy | 67.6% | 81.7% | 76.0% | 82.3% | 77.1% | **78.5%** |
| Context precision | 58.2% | 68.3% | 72.3% | 73.2% | 73.2% | **72.9%** |
| Context recall | 79.3% | 96.0% | 93.3% | 88.0% | 82.0% | **87.8%** |

Every final run beats the "before" run on all four RAGAS metrics, and the project's own judge moves the same way (faithfulness 69.4% in v5-B against a final mean of 85.6%; see [README.md](README.md) section 0). R19 and R22, which scored 0 on every metric before, now reach 100% context recall in every final run and 75–100% faithfulness.

Two caveats. Up to v7-B the results file cut each answer at 900 characters, so RAGAS scored shortened versions of the longest answers (R10, R13, R20, R23, R24); from v8-B it stores the full answer. And from v8-B the reference answers are the reviewed ones, which RAGAS uses for context precision and recall, so v7-B and v8–v10 are not strictly comparable on those two metrics.

The two judges still disagree on single answers (for example R06 and R07 in v7-B), which is why the manual judge check matters.

The rest of this page describes the first RAGAS run (v5-B) and what it showed.

## Setup

| Item | Value |
|---|---|
| System under test | AI Deputy CISO, hybrid retrieval, prompt variant B (app default), gpt-4o-mini |
| Run | `real-v5-B` (2026-12-20): 25 answerable golden questions + 2 unanswerable |
| RAGAS judge | gpt-4o-mini, temperature 0 (the only chat model the course key allows) |
| RAGAS embeddings | text-embedding-3-small (for answer relevancy) |
| Inputs per question | question, system answer, retrieved chunk texts (the contexts the model actually saw), reference answer from `eval/golden-rag.json` |
| Raw files | [`eval/results/rag-real-v5-B.json`](../../eval/results/rag-real-v5-B.json) (answers + contexts), [`eval/results/ragas-real-v5-B.md`](../../eval/results/ragas-real-v5-B.md) (per-question RAGAS scores) |

RAGAS scores only the answerable questions. Abstention on the 2 unanswerable questions is measured by the project's own script (2/2 correct in this run).

## Results: RAGAS vs the project's own judge, same run

| Metric | RAGAS | Project script (`npm run eval -- rag`) | How each one measures it |
|---|---|---|---|
| Faithfulness | **78.0%** | 69.4% | RAGAS splits the answer into claims and checks each against the contexts; the project judge gives one 0–1 score per answer |
| Answer relevancy | **67.6%** | 80.4% | RAGAS generates questions from the answer and compares them with the real question by embedding similarity; the project judge rates relevance directly |
| Context precision | **58.2%** | 46.3% | RAGAS: are the useful chunks ranked first (judged against the reference answer); project: share of retrieved sections that are expected sections |
| Context recall | **79.3%** | 71.9% | RAGAS: share of reference-answer statements found in the contexts; project: share of expected sections retrieved |
| Citation accuracy | not measured | 50.0% | Project only: cited sections that are expected sections |
| Abstention (unanswerable) | not measured | 100% (2/2) | Project only |

All 25 items were scored by RAGAS for every metric (no judge failures).

## What the comparison shows

1. **The two methods agree on the weak items.** R19 and R22 score 0 on every RAGAS metric and in the project script: in this run the model said the topic was not in its sources even though the expected section exists (over-abstention, a known issue since v3). R06, R12 and R14 are low in both.
2. **They disagree on some individual answers**, which is why a manual check of the judge matters. R09 gets faithfulness 100% from the project judge and 0% from RAGAS (the answer cites MORB App. 78 where App. 75 was expected, and RAGAS found its claims unsupported by the retrieved text). R24 and R14 also differ by 30+ points. These items are good candidates for Gann's manual review in `capstone-review/golden-set-and-judge-review.xlsx`.
3. **RAGAS is more generous on retrieval** (precision and recall) because it judges whether the *content* needed for the reference answer was retrieved, while the project script requires the exact expected section ID. Both views are useful: RAGAS says whether the model had what it needed; the project script says whether retrieval found the right regulation section.
4. **RAGAS answer relevancy is lower** because short answers that hedge or add caveats generate questions that drift from the original wording. It penalises abstentions strongly (an abstention scores 0).

## Run-to-run variance (important for reading every table)

The real-model runs are noisy. `real-v5-B` used the same application code, prompt and data as the earlier `real-v4-B` run, yet the project script's scores moved by up to 13 points:

| Metric (project script) | v4-B | v5-B (same code) | Change |
|---|---|---|---|
| Faithfulness | 78.3% | 69.4% | −8.9 |
| Answer relevancy | 83.6% | 80.4% | −3.2 |
| Context precision | 48.0% | 46.3% | −1.7 |
| Context recall | 83.9% | 71.9% | −12.0 |
| Citation accuracy | 62.9% | 50.0% | −12.9 |
| Abstention | 100% | 100% | 0 |

The cause is that the model writes its own search queries and decides when to abstain, and the gateway does not offer a fixed seed. One run per version is therefore not enough to claim a gain smaller than about 10 points. The headline numbers in [README.md](README.md) section 0 are single runs and should be read with this margin; the robust findings are the ones that hold in every run (abstention fixed from v3 onwards, routing fixed in v4, the same weak items R19/R22/R12).

## How to run it again

```bash
# 1. Produce a results file that includes the retrieved contexts (needs OPENAI_* in .env)
npm run eval -- rag --label real-v6-B
# 2. Score it with RAGAS (Python 3.10+)
python -m venv .venv-ragas && . .venv-ragas/bin/activate      # Windows: .venv-ragas\Scripts\activate
pip install -r eval/requirements-ragas.txt
python eval/ragas_eval.py eval/results/rag-real-v6-B.json --label real-v6-B
# writes eval/results/ragas-real-v6-B.json and .md
```

The script reads `OPENAI_BASE_URL`, `OPENAI_API_KEY` and `OPENAI_MODEL` from `.env` and never writes the key to its output. Set `RAGAS_DO_NOT_TRACK=true` to turn off RAGAS usage telemetry.

## Limitations

- The RAGAS judge is the same model as the system (gpt-4o-mini), because the course key allows no other chat model. A judge from a different model family would be stronger.
- One RAGAS run. RAGAS itself also varies between runs (it samples the LLM), though less than the system under test.
- Eval tracing (Langfuse or LangSmith, also named in the course spec) is not set up yet; it needs an account. The app already records its own trace for every request (agents, tool calls, tokens, cost, latency), opened from the "trace" link on each AI answer or from AI Agent Center → Recent executions.
