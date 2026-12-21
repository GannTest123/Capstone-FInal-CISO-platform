# RAG evaluation: real-v9-B (retrieval=hybrid, provider=openai, judge=llm, prompt variant=B)

> Faithfulness and answer relevancy scored by LLM-as-judge (prompt in eval/judge-prompt.md). Manual review of a judged sample: NOT YET DONE.

| Metric | Value |
|---|---|
| Faithfulness | 89.6% |
| Answer relevancy | 94.8% |
| Context precision | 54.6% |
| Context recall | 92.7% |
| Citation accuracy | 80.7% |
| Abstention accuracy (unanswerable) | 100.0% |
| Latency p50 / p95 | 6070 / 9922 ms |

| ID | Expected | Retrieved | Cited | Recall | Faithful | Relevancy | Notes |
|---|---|---|---|---|---|---|---|
| R01 | MORB Sec. 148 | MORB Sec. 148 | MORB Sec. 148 | 100.0% | 100.0% | 100.0% |  |
| R02 | MORB Sec. 148 | MORB Sec. 148, MORB App. 75 | MORB Sec. 148 | 100.0% | 100.0% | 100.0% |  |
| R03 | MORB Sec. 148 | MORB Sec. 148, MORB App. 75 | MORB Sec. 148 | 100.0% | 100.0% | 100.0% |  |
| R04 | MORB Sec. 148 | MORB Sec. 148, MORB App. 75 | MORB Sec. 148 | 100.0% | 100.0% | 100.0% |  |
| R05 | MORB Sec. 148 | MORB Sec. 146, MORB Sec. 148, MORB App. 79 | MORB Sec. 148 | 100.0% | 70.0% | 80.0% |  |
| R06 | MORB Sec. 148 | MORB Sec. 142, MORB Sec. 143, MORB Sec. 148, MORB App. 103 |  | 100.0% | 0.0% | 0.0% |  |
| R07 | MORB Sec. 148, MORB App. 74, MORB App. 75, MORB App. 76, MORB App. 77, MORB App. 78, MORB App. 79 | MORB Sec. 142, MORB Sec. 143, MORB Sec. 155 |  | 0.0% | 50.0% | 100.0% | challenger flagged App. 74/App. 75/App. 76/App. 77/App. 78/App. 79 |
| R08 | MORB Sec. 149 | MORB Sec. 149, MORB Sec. 151 |  | 100.0% | 100.0% | 100.0% |  |
| R09 | MORB App. 75 | MORB Sec. 148, MORB App. 75 | MORB App. 75 | 100.0% | 100.0% | 100.0% |  |
| R10 | MORB App. 75 | MORB Sec. 148, MORB App. 75 | MORB App. 75, MORB Sec. 148 | 100.0% | 100.0% | 100.0% |  |
| R11 | MORB App. 75 | MORB Sec. 149, MORB App. 75, MORB App. 76, MORB App. 79 | MORB App. 75 | 100.0% | 100.0% | 100.0% |  |
| R12 | MORB App. 74 | MORB Sec. 148, MORB App. 74 | MORB App. 74 | 100.0% | 100.0% | 100.0% |  |
| R13 | MORB App. 76 | MORB Sec. 144, MORB Sec. 146, MORB App. 76, MORB App. 77 | MORB App. 76, MORB App. 77 | 100.0% | 100.0% | 100.0% |  |
| R14 | MORB App. 77 | MORB Sec. 144, MORB Sec. 146, MORB Sec. 155, MORB App. 75, MORB App. 76, MORB App. 77 | MORB App. 77 | 100.0% | 100.0% | 100.0% |  |
| R15 | MORB App. 78 | MORB App. 78, MORB App. 103 | MORB App. 78 | 100.0% | 100.0% | 100.0% |  |
| R16 | MORB App. 78 | MORB Sec. 148, MORB App. 78, MORB App. 103 | MORB App. 78 | 100.0% | 100.0% | 100.0% |  |
| R17 | MORB App. 103 | MORB App. 78, MORB App. 103 | MORB App. 103 | 100.0% | 100.0% | 100.0% |  |
| R18 | MORB App. 79 | MORB Sec. 151, MORB App. 79 | MORB App. 79 | 100.0% | 100.0% | 100.0% |  |
| R19 | MORB App. 113 | MORB Sec. 148, MORB App. 113 | MORB App. 113 | 100.0% | 80.0% | 100.0% |  |
| R20 | RA 10173 Sec. 20 | MORB App. 75, RA 10173 Sec. 16, RA 10173 Sec. 20, RA 10173 Sec. 21 | RA 10173 Sec. 20 | 100.0% | 100.0% | 100.0% |  |
| R21 | RA 10173 Sec. 20 | MORB App. 75, RA 10173 Sec. 7, RA 10173 Sec. 9, RA 10173 Sec. 16, RA 10173 Sec. 20 | RA 10173 Sec. 20 | 100.0% | 100.0% | 100.0% |  |
| R22 | RA 10173 Sec. 30 | RA 10173 Sec. 20, RA 10173 Sec. 26, RA 10173 Sec. 27, RA 10173 Sec. 28, RA 10173 Sec. 30 | RA 10173 Sec. 30 | 100.0% | 100.0% | 100.0% |  |
| R23 | MORB Sec. 148, RA 10173 Sec. 20 | MORB App. 75, MORB App. 103, RA 10173 Sec. 12, RA 10173 Sec. 16, RA 10173 Sec. 20 | RA 10173 Sec. 20, MORB App. 75 | 50.0% | 70.0% | 90.0% |  |
| R24 | RA 10173 Sec. 21, RA 10173 Sec. 20, MORB App. 78 | MORB App. 78, MORB App. 103, RA 10173 Sec. 3, RA 10173 Sec. 20 | MORB App. 78, MORB App. 103, RA 10173 Sec. 20 | 66.7% | 90.0% | 100.0% |  |
| R25 | RA 10173 Sec. 11, RA 10173 Sec. 16 | RA 10173 Sec. 13, MORB App. 103, RA 10173 Sec. 18, RA 10173 Sec. 11, RA 10173 Sec. 12, RA 10173 Sec. 14 | RA 10173 Sec. 16, RA 10173 Sec. 11 | 100.0% | 80.0% | 100.0% |  |
| U01 | (unanswerable) |  |  | – | – | – | abstained: yes |
| U02 | (unanswerable) | MORB Sec. 145, MORB Sec. 155, MORB Sec. 156, MORB App. 103 |  | – | – | – | abstained: yes |