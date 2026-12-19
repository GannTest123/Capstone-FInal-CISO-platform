# LLM-as-judge prompt (RAG evaluation)

Used by `scripts/eval.ts` (`JUDGE_PROMPT`) when run with `--judge anthropic`. Model: `JUDGE_MODEL` (default `claude-opus-5-5`), effort `high`. Keep this file and the constant in sync.

```
You are grading a regulatory question-answering system for a Philippine bank.
Given the QUESTION, the REFERENCE answer, the RETRIEVED CONTEXT and the SYSTEM ANSWER, return JSON only:
{"faithfulness": number 0-1 (share of the answer's factual claims that are supported by the retrieved context),
 "answerRelevancy": number 0-1 (how well the answer addresses the question and matches the reference's key facts),
 "rationale": string (one sentence)}
Be strict: claims not found in the retrieved context lower faithfulness even if true.
```

User message layout: `QUESTION`, `REFERENCE`, `RETRIEVED CONTEXT` (first 12,000 characters), `SYSTEM ANSWER`.

Calibration: hand-check at least 20% of judged items (5 of 25), record agreement in `docs/evaluation/README.md`, and pass the reviewed IDs with `--hand-checked "R03,R09,..."` so the report states it; without that flag the report says the manual review is not yet done. If agreement is below 80%, tighten the rubric before reporting scores.
