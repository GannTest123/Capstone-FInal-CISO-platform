# Debugged failure 2: R02, the two-hour notification rule

## Symptom

Golden question R02: "Within how many hours must a bank notify the BSP after discovering a reportable major cyber-related incident?" The correct answer (MORB Sec. 148, event-driven reporting) is **two hours** from discovery, followed by a follow-up report within 24 hours.

In every real-model run up to v5-B, the AI Deputy CISO answered **24 hours**:

> "A bank must notify the Bangko Sentral within twenty-four (24) hours from the discovery of a reportable major cyber-related incident." (run v5-B)

This is the worst kind of error for a compliance tool: the citation was right (MORB Sec. 148, really retrieved, so the Audit Challenger kept it) and the answer sounded authoritative, but the deadline was wrong by a factor of twelve.

## Investigation

1. **Retrieval was not the problem.** The evaluation file saves the chunks the model retrieved. For R02 they were all from MORB Sec. 148, and one of them (`chk_grabi4vx_0210`) contains the sentence "shall notify the appropriate supervising department of the Bangko Sentral within two (2) hours from discovery".
2. **So why did the model miss it?** The tool result is what the model actually reads, not the database row. `search_regulations` and `get_section` built each result with `c.content.slice(0, 1400)`.
3. In chunk 0210 the two-hour sentence starts at **character 1,396**. The model received the text up to "within two (2) h" and nothing after it. The next chunk began with the 24-hour follow-up report, which the model saw in full, so it answered with the only deadline it could read.
4. **Scale of the problem:** chunk length in the corpus averages 1,589 characters and reaches 2,510; **489 of 607 chunks (80%) were being cut**.
5. The evaluation hid this, because the RAG scorer judged faithfulness against the full chunk text from the database, not against the truncated text the model saw.

## Fix (v6)

- `src/server/ai/tools.ts`: both regulatory tools now send whole chunks (safety cap 3,000 characters, above the longest chunk). Six whole chunks are about 2,500 tokens per search, only slightly more than the cut version.
- Prompt variant B: "Quote deadlines, time limits, amounts and penalties exactly as the retrieved text states them, and say which obligation each one belongs to (for example an initial notice versus a follow-up report)."

## Result

| Run | R02 answer | RAG faithfulness (suite) | Citation accuracy (suite) |
|---|---|---|---|
| v4-B (before) | 24 hours | 78.3% | 62.9% |
| v5-B (before, repeat) | 24 hours | 69.4% | 50.0% |
| v6-B (after) | 2 hours, MORB Sec. 148 | 84.7% | 72.3% |
| v7-B (after) | 2 hours, MORB Sec. 148 | 90.0% | 80.0% |
| v8-B, v9-B, v10-B (after, final code, reviewed references) | 2 hours in all three runs | mean 85.6% | mean 72.1% |

Because 80% of chunks were affected, the fix also helped questions beyond R02. Other v6 changes (no guessed appendix numbers, search before abstaining, the R22 retrieval fix) contributed too, so the suite gain is not all from this fix; R02 itself is fully explained by it.

## Lesson

Evaluate what the model actually sees. A retrieval metric that checks chunk IDs, or a judge that reads the stored chunk, can both look healthy while the prompt receives something else. The tool result passed to the model is part of the system under test.
