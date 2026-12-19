# RAG evaluation: baseline-v1 (retrieval=vector, provider=mock, judge=heuristic)

> Faithfulness and answer relevancy here are heuristic token-overlap proxies (mock mode). Re-run with `--provider anthropic` for LLM-as-judge scores.

| Metric | Value |
|---|---|
| Faithfulness | 95.0% |
| Answer relevancy | 20.1% |
| Context precision | 42.0% |
| Context recall | 86.6% |
| Citation accuracy | 64.0% |
| Abstention accuracy (unanswerable) | 0.0% |
| Latency p50 / p95 | 5 / 7 ms |

| ID | Expected | Retrieved | Cited | Recall | Faithful | Relevancy | Notes |
|---|---|---|---|---|---|---|---|
| R01 | MORB Sec. 148 | MORB Sec. 148, MORB Sec. 151, MORB Sec. 155, MORB App. 77, MORB App. 75 | MORB Sec. 155 | 100.0% | 100.0% | 25.0% |  |
| R02 | MORB Sec. 148 | MORB Sec. 148, MORB App. 75 | MORB Sec. 148 | 100.0% | 100.0% | 5.3% |  |
| R03 | MORB Sec. 148 | MORB Sec. 148, MORB App. 75 | MORB Sec. 148 | 100.0% | 100.0% | 10.7% |  |
| R04 | MORB Sec. 148 | MORB Sec. 148 | MORB Sec. 148 | 100.0% | 100.0% | 0.0% |  |
| R05 | MORB Sec. 148 | MORB Sec. 148, MORB Sec. 150, MORB App. 79 | MORB Sec. 150 | 100.0% | 100.0% | 0.0% |  |
| R06 | MORB Sec. 148 | MORB Sec. 147, MORB Sec. 148, MORB App. 74, MORB App. 79 | MORB Sec. 148 | 100.0% | 100.0% | 11.8% |  |
| R07 | MORB Sec. 148, MORB App. 74, MORB App. 75, MORB App. 76, MORB App. 77, MORB App. 78, MORB App. 79 | MORB Sec. 141, MORB Sec. 142, MORB Sec. 148, MORB Sec. 155 | MORB Sec. 141 | 14.3% | 100.0% | 7.7% | challenger flagged Appendix 69 |
| R08 | MORB Sec. 149 | MORB Sec. 145, MORB Sec. 149, MORB Sec. 152, MORB Sec. 153, MORB App. 75 | MORB Sec. 149 | 100.0% | 100.0% | 17.6% |  |
| R09 | MORB App. 75 | MORB Sec. 148, MORB App. 75 | MORB App. 75 | 100.0% | 100.0% | 46.2% |  |
| R10 | MORB App. 75 | MORB Sec. 148, MORB App. 75 | MORB App. 75 | 100.0% | 100.0% | 58.3% |  |
| R11 | MORB App. 75 | MORB App. 75, MORB App. 76 | MORB App. 75 | 100.0% | 100.0% | 26.7% |  |
| R12 | MORB App. 74 | MORB Sec. 148, MORB Sec. 156, MORB App. 74, MORB App. 77, MORB App. 79 | MORB App. 74 | 100.0% | 100.0% | 12.0% |  |
| R13 | MORB App. 76 | MORB Sec. 141, MORB Sec. 148, MORB App. 74, MORB App. 76, MORB App. 77 | MORB App. 76 | 100.0% | 100.0% | 36.4% |  |
| R14 | MORB App. 77 | MORB Sec. 143, MORB Sec. 144, MORB Sec. 146, MORB Sec. 153, MORB App. 77 | MORB App. 77 | 100.0% | 100.0% | 11.8% |  |
| R15 | MORB App. 78 | MORB Sec. 145, MORB Sec. 153, MORB App. 78, MORB App. 103 | MORB App. 103 | 100.0% | 100.0% | 6.3% |  |
| R16 | MORB App. 78 | MORB Sec. 152, MORB Sec. 154, MORB App. 78, MORB App. 79 | MORB App. 79 | 100.0% | 75.0% | 15.8% |  |
| R17 | MORB App. 103 | MORB Sec. 148, MORB App. 75, MORB App. 103 | MORB Sec. 148 | 100.0% | 100.0% | 5.9% |  |
| R18 | MORB App. 79 | MORB Sec. 145, MORB Sec. 152, MORB App. 79 | MORB App. 79 | 100.0% | 100.0% | 19.2% |  |
| R19 | MORB App. 113 |  |  | 0.0% | 0.0% | 0.0% |  |
| R20 | RA 10173 Sec. 20 | RA 10173 Sec. 7, RA 10173 Sec. 11, RA 10173 Sec. 14, RA 10173 Sec. 15, RA 10173 Sec. 20, RA 10173 Sec. 24 | RA 10173 Sec. 20 | 100.0% | 100.0% | 56.5% |  |
| R21 | RA 10173 Sec. 20 | RA 10173 Sec. 11, RA 10173 Sec. 13, RA 10173 Sec. 14, RA 10173 Sec. 20 | RA 10173 Sec. 20 | 100.0% | 100.0% | 15.4% |  |
| R22 | RA 10173 Sec. 30 | RA 10173 Sec. 18, RA 10173 Sec. 8, RA 10173 Sec. 20, RA 10173 Sec. 29, RA 10173 Sec. 30 | RA 10173 Sec. 30 | 100.0% | 100.0% | 61.9% |  |
| R23 | MORB Sec. 148, RA 10173 Sec. 20 | MORB App. 79, RA 10173 Sec. 16, RA 10173 Sec. 20, RA 10173 Sec. 28 | MORB App. 79 | 50.0% | 100.0% | 8.6% |  |
| R24 | RA 10173 Sec. 21, RA 10173 Sec. 20, MORB App. 78 | RA 10173 Sec. 40, MORB App. 75, RA 10173 Sec. 7, RA 10173 Sec. 9, RA 10173 Sec. 11 | RA 10173 Sec. 40 | 0.0% | 100.0% | 9.8% |  |
| R25 | RA 10173 Sec. 11, RA 10173 Sec. 16 | RA 10173 Sec. 13, RA 10173 Sec. 18, RA 10173 Sec. 11, RA 10173 Sec. 15, RA 10173 Sec. 16 | RA 10173 Sec. 16 | 100.0% | 100.0% | 33.3% |  |
| U01 | (unanswerable) |  |  | – | – | – | abstained: NO |
| U02 | (unanswerable) | MORB Sec. 148, MORB Sec. 150, MORB Sec. 155, MORB App. 78 | MORB Sec. 155 | – | – | – | abstained: NO |