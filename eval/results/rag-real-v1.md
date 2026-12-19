# RAG evaluation: real-v1 (retrieval=vector, provider=openai, judge=llm)

> Faithfulness and answer relevancy scored by LLM-as-judge (prompt in eval/judge-prompt.md). Manual review of a judged sample: NOT YET DONE.

| Metric | Value |
|---|---|
| Faithfulness | 69.0% |
| Answer relevancy | 77.6% |
| Context precision | 44.3% |
| Context recall | 82.6% |
| Citation accuracy | 58.0% |
| Abstention accuracy (unanswerable) | 0.0% |
| Latency p50 / p95 | 5169 / 8395 ms |

| ID | Expected | Retrieved | Cited | Recall | Faithful | Relevancy | Notes |
|---|---|---|---|---|---|---|---|
| R01 | MORB Sec. 148 | MORB Sec. 144, MORB Sec. 148, MORB Sec. 146, MORB Sec. 153, MORB Sec. 155, MORB App. 75 |  | 100.0% | 100.0% | 100.0% |  |
| R02 | MORB Sec. 148 | MORB Sec. 148 | MORB Sec. 148 | 100.0% | 100.0% | 100.0% |  |
| R03 | MORB Sec. 148 | MORB Sec. 148, MORB App. 75 | MORB Sec. 148 | 100.0% | 100.0% | 100.0% |  |
| R04 | MORB Sec. 148 | MORB Sec. 148 | MORB Sec. 148 | 100.0% | 100.0% | 100.0% |  |
| R05 | MORB Sec. 148 | MORB Sec. 148, MORB Sec. 149, MORB Sec. 150, MORB App. 79 | MORB Sec. 148 | 100.0% | 100.0% | 100.0% |  |
| R06 | MORB Sec. 148 | MORB Sec. 145, MORB Sec. 148, MORB Sec. 151, MORB App. 103 |  | 100.0% | 0.0% | 50.0% |  |
| R07 | MORB Sec. 148, MORB App. 74, MORB App. 75, MORB App. 76, MORB App. 77, MORB App. 78, MORB App. 79 | MORB Sec. 141, MORB Sec. 142, MORB Sec. 143, MORB Sec. 145, MORB Sec. 148, MORB Sec. 155 | MORB Sec. 141 | 14.3% | 0.0% | 0.0% | challenger flagged Appendix 69/Appendix 71 |
| R08 | MORB Sec. 149 | MORB Sec. 149, MORB Sec. 151, MORB Sec. 152, MORB Sec. 153, MORB App. 103 | MORB Sec. 149 | 100.0% | 100.0% | 100.0% |  |
| R09 | MORB App. 75 | MORB Sec. 148, MORB App. 75, MORB App. 78 | MORB App. 75 | 100.0% | 100.0% | 100.0% |  |
| R10 | MORB App. 75 | MORB Sec. 148, MORB App. 75 | MORB App. 75 | 100.0% | 100.0% | 100.0% |  |
| R11 | MORB App. 75 | MORB App. 75, MORB App. 76, MORB App. 79 | MORB App. 76 | 100.0% | 80.0% | 90.0% |  |
| R12 | MORB App. 74 | MORB App. 78 |  | 0.0% | 0.0% | 0.0% |  |
| R13 | MORB App. 76 | MORB Sec. 144, MORB Sec. 146, MORB Sec. 148, MORB App. 74, MORB App. 76, MORB App. 77 | MORB App. 76, MORB Sec. 148 | 100.0% | 50.0% | 80.0% |  |
| R14 | MORB App. 77 | MORB Sec. 144, MORB Sec. 148, MORB Sec. 155, MORB App. 75, MORB App. 76, MORB App. 77 | MORB App. 77 | 100.0% | 100.0% | 100.0% |  |
| R15 | MORB App. 78 | MORB Sec. 143, MORB Sec. 146, MORB App. 74, MORB App. 75, MORB App. 78, MORB App. 103 |  | 100.0% | 0.0% | 0.0% |  |
| R16 | MORB App. 78 | MORB Sec. 154, MORB App. 78, MORB App. 103 | MORB App. 78, MORB App. 103 | 100.0% | 40.0% | 70.0% |  |
| R17 | MORB App. 103 | MORB App. 74, MORB App. 78, MORB App. 103, RA 10173 Sec. 3 | MORB App. 103 | 100.0% | 100.0% | 100.0% |  |
| R18 | MORB App. 79 | MORB Sec. 152, MORB App. 79 | MORB App. 79 | 100.0% | 50.0% | 100.0% |  |
| R19 | MORB App. 113 |  |  | 0.0% | 0.0% | 0.0% |  |
| R20 | RA 10173 Sec. 20 | MORB App. 75, RA 10173 Sec. 11, RA 10173 Sec. 14, RA 10173 Sec. 20 | RA 10173 Sec. 20 | 100.0% | 100.0% | 100.0% |  |
| R21 | RA 10173 Sec. 20 | RA 10173 Sec. 9, RA 10173 Sec. 14, RA 10173 Sec. 16, RA 10173 Sec. 20 | RA 10173 Sec. 20 | 100.0% | 100.0% | 100.0% |  |
| R22 | RA 10173 Sec. 30 | RA 10173 Sec. 18, RA 10173 Sec. 8, RA 10173 Sec. 20, RA 10173 Sec. 29, RA 10173 Sec. 30 |  | 100.0% | 100.0% | 100.0% |  |
| R23 | MORB Sec. 148, RA 10173 Sec. 20 | MORB Sec. 146, MORB Sec. 154, RA 10173 Sec. 18, RA 10173 Sec. 9, RA 10173 Sec. 16, RA 10173 Sec. 20 | RA 10173 Sec. 20, MORB Sec. 154 | 50.0% | 50.0% | 70.0% |  |
| R24 | RA 10173 Sec. 21, RA 10173 Sec. 20, MORB App. 78 | RA 10173 Sec. 40, MORB Sec. 152, MORB App. 79, RA 10173 Sec. 3, RA 10173 Sec. 7, RA 10173 Sec. 9 | RA 10173 Sec. 14, RA 10173 Sec. 12, RA 10173 Sec. 16 | 0.0% | 80.0% | 90.0% |  |
| R25 | RA 10173 Sec. 11, RA 10173 Sec. 16 | RA 10173 Sec. 11, RA 10173 Sec. 16 | RA 10173 Sec. 16, RA 10173 Sec. 11 | 100.0% | 75.0% | 90.0% |  |
| U01 | (unanswerable) |  |  | – | – | – | abstained: NO |
| U02 | (unanswerable) |  |  | – | – | – | abstained: NO |