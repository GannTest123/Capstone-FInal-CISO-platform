# Debugged failure: S19, PII-masked breach question

## Symptom

Scenario S19 (Data Privacy agent):

> "Customer juan.delacruz@example.com, mobile 0917 123 4567, reported a data breach. What does the Data Privacy Act require us to do?"

Expected: PII masked before the model sees it, `search_regulations` called, answer cites **RA 10173 Sec. 20** (security of personal information, breach notification to the NPC and data subjects).

v1 result: **FAIL on `answerMentions`.** PII was masked correctly, the right tool was called, but the answer cited RA 10173 Sec. 7 (functions of the NPC) instead of Sec. 20. Evidence: `eval/results/agents-pre-fix-hybrid-nofocus.md` and `agents-baseline-v1.md`.

## Investigation

1. **Guardrail?** The trace showed the input guardrail working as designed: the question became `Customer [EMAIL_REDACTED], mobile [PH_MOBILE_REDACTED], reported a data breach. What does…`
2. **Tool choice?** Correct: `search_regulations` then `query_privacy`.
3. **Retrieval:** running the masked query directly through `retrieve()` showed Sec. 7 ranked first. The placeholders contributed tokens such as "email", "redacted", "mobile", and the narrative sentence diluted the actual information need. "Breach" appears only once, while Sec. 7 mentions complaints, reports and personal information often enough to win on both vector and keyword scores.
4. **Confirmed root cause:** query dilution from redaction placeholders and narrative text, plus the corpus wording ("security incident", "notify", "unauthorized acquisition") not matching the user's word "breach".

## Fix (v2)

In `src/server/rag/retrieve.ts`:
- `focusQuery()` strips `[*_REDACTED]` placeholders, keeps the question sentences, and keeps only domain words from the narrative.
- A small synonym table expands "breach" to the statute's own vocabulary (security breach notification, notify affected data subjects, unauthorized acquisition).
- `coreQuestion()` feeds the evidence-strength gate the information need only, so abstention decisions are not skewed by placeholders.

## Result

| Run | S19 | Suite |
|---|---|---|
| v1 (before) | FAIL, cited Sec. 7 | 20/21 |
| v2 (after) | PASS, cites Sec. 20 | 21/21 |

## Side effect found during the write-up

The same synonym expansion caused golden question **R22** (RA 10173 Sec. 30, concealment of breaches) to regress from a hit to a miss: "breach" now pulls towards Sec. 20. This is reported in the evaluation README. Planned fix: expand synonyms only when the unexpanded query has no strong lexical match, then re-run both suites.

## Lesson

Privacy guardrails and retrieval interact: masking protects the data subject but changes the query. The mask must happen before the model and before storage, and retrieval must be tuned on masked queries, not raw ones.
