# RAG evaluation: real-v8-B (retrieval=hybrid, provider=openai, judge=llm, prompt variant=B)

> Faithfulness and answer relevancy scored by LLM-as-judge (prompt in eval/judge-prompt.md). Manual review of the judge: done by Gann on the run v7-B answers (R03, R09, R14 and R20 scored, U01 unscored because the judge does not score abstentions): 4 of 4 agree within 0.2. This run (v8-B) uses the reviewed reference answers; its answers were not hand-checked.

| Metric | Value |
|---|---|
| Faithfulness | 84.9% |
| Answer relevancy | 91.0% |
| Context precision | 57.9% |
| Context recall | 96.1% |
| Citation accuracy | 75.6% |
| Abstention accuracy (unanswerable) | 100.0% |
| Latency p50 / p95 | 5682 / 9824 ms |

| ID | Expected | Retrieved | Cited | Recall | Faithful | Relevancy | Notes |
|---|---|---|---|---|---|---|---|
| R01 | MORB Sec. 148 | MORB Sec. 145, MORB Sec. 148, MORB Sec. 147, MORB Sec. 152 |  | 100.0% | 100.0% | 100.0% |  |
| R02 | MORB Sec. 148 | MORB Sec. 148, MORB App. 75 |  | 100.0% | 100.0% | 100.0% |  |
| R03 | MORB Sec. 148 | MORB Sec. 148, MORB App. 75 | MORB Sec. 148 | 100.0% | 100.0% | 100.0% |  |
| R04 | MORB Sec. 148 | MORB Sec. 148, MORB App. 75 | MORB Sec. 148 | 100.0% | 100.0% | 100.0% |  |
| R05 | MORB Sec. 148 | MORB Sec. 146, MORB Sec. 148, MORB App. 79 | MORB Sec. 148 | 100.0% | 90.0% | 100.0% |  |
| R06 | MORB Sec. 148 | MORB Sec. 142, MORB Sec. 143, MORB Sec. 148, MORB App. 103 | MORB Sec. 148 | 100.0% | 0.0% | 0.0% |  |
| R07 | MORB Sec. 148, MORB App. 74, MORB App. 75, MORB App. 76, MORB App. 77, MORB App. 78, MORB App. 79 | MORB Sec. 142, MORB Sec. 143, MORB Sec. 144, MORB Sec. 155, MORB App. 74, MORB App. 75 |  | 85.7% | 71.4% | 85.7% |  |
| R08 | MORB Sec. 149 | MORB Sec. 149, MORB Sec. 151 | MORB Sec. 149 | 100.0% | 100.0% | 100.0% |  |
| R09 | MORB App. 75 | MORB Sec. 148, MORB App. 75 | MORB App. 75 | 100.0% | 100.0% | 100.0% |  |
| R10 | MORB App. 75 | MORB Sec. 148, MORB App. 75 | MORB App. 75, MORB Sec. 148 | 100.0% | 100.0% | 100.0% |  |
| R11 | MORB App. 75 | MORB Sec. 148, MORB App. 75 |  | 100.0% | 0.0% | 0.0% |  |
| R12 | MORB App. 74 | MORB Sec. 143, MORB Sec. 148, MORB App. 74, MORB App. 75 | MORB App. 74 | 100.0% | 100.0% | 100.0% |  |
| R13 | MORB App. 76 | MORB Sec. 144, MORB Sec. 146, MORB App. 76, MORB App. 77 | MORB App. 76, MORB App. 77 | 100.0% | 100.0% | 100.0% |  |
| R14 | MORB App. 77 | MORB Sec. 144, MORB Sec. 146, MORB Sec. 155, MORB App. 75, MORB App. 76, MORB App. 77 | MORB App. 77 | 100.0% | 80.0% | 100.0% | challenger flagged section 3 |
| R15 | MORB App. 78 | MORB App. 78, MORB App. 103 | MORB App. 78 | 100.0% | 100.0% | 100.0% |  |
| R16 | MORB App. 78 | MORB Sec. 148, MORB App. 78, MORB App. 103 | MORB App. 78 | 100.0% | 100.0% | 100.0% |  |
| R17 | MORB App. 103 | MORB App. 78, MORB App. 103 | MORB App. 103 | 100.0% | 100.0% | 100.0% |  |
| R18 | MORB App. 79 | MORB Sec. 151, MORB App. 79 | MORB App. 79 | 100.0% | 100.0% | 100.0% |  |
| R19 | MORB App. 113 | MORB Sec. 148, MORB App. 113 | MORB App. 113 | 100.0% | 80.0% | 100.0% |  |
| R20 | RA 10173 Sec. 20 | MORB App. 75, RA 10173 Sec. 14, RA 10173 Sec. 16, RA 10173 Sec. 20 | RA 10173 Sec. 20 | 100.0% | 100.0% | 100.0% |  |
| R21 | RA 10173 Sec. 20 | RA 10173 Sec. 13, RA 10173 Sec. 16, RA 10173 Sec. 20 | RA 10173 Sec. 20 | 100.0% | 100.0% | 100.0% |  |
| R22 | RA 10173 Sec. 30 | RA 10173 Sec. 20, RA 10173 Sec. 26, RA 10173 Sec. 27, RA 10173 Sec. 28, RA 10173 Sec. 30 | RA 10173 Sec. 30 | 100.0% | 100.0% | 100.0% |  |
| R23 | MORB Sec. 148, RA 10173 Sec. 20 | MORB App. 75, MORB App. 103, RA 10173 Sec. 12, RA 10173 Sec. 16, RA 10173 Sec. 20 | MORB App. 75, RA 10173 Sec. 20 | 50.0% | 50.0% | 100.0% |  |
| R24 | RA 10173 Sec. 21, RA 10173 Sec. 20, MORB App. 78 | MORB App. 78, MORB App. 103, RA 10173 Sec. 20 | MORB App. 78, RA 10173 Sec. 20 | 66.7% | 90.0% | 100.0% |  |
| R25 | RA 10173 Sec. 11, RA 10173 Sec. 16 | RA 10173 Sec. 13, MORB App. 103, RA 10173 Sec. 18, RA 10173 Sec. 11, RA 10173 Sec. 12, RA 10173 Sec. 14 | RA 10173 Sec. 16, RA 10173 Sec. 18, RA 10173 Sec. 17, RA 10173 Sec. 11, RA 10173 Sec. 12 | 100.0% | 60.0% | 90.0% |  |
| U01 | (unanswerable) |  |  | – | – | – | abstained: yes |
| U02 | (unanswerable) |  |  | – | – | – | abstained: yes |