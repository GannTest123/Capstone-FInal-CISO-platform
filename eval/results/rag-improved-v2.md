# RAG evaluation: improved-v2 (retrieval=hybrid, provider=mock, judge=heuristic)

> Faithfulness and answer relevancy here are heuristic token-overlap proxies (mock mode). Re-run with `--provider anthropic` for LLM-as-judge scores.

| Metric | Value |
|---|---|
| Faithfulness | 100.0% |
| Answer relevancy | 21.4% |
| Context precision | 56.7% |
| Context recall | 89.3% |
| Citation accuracy | 76.0% |
| Abstention accuracy (unanswerable) | 100.0% |
| Latency p50 / p95 | 14 / 27 ms |

| ID | Expected | Retrieved | Cited | Recall | Faithful | Relevancy | Notes |
|---|---|---|---|---|---|---|---|
| R01 | MORB Sec. 148 | MORB Sec. 145, MORB Sec. 148 | MORB Sec. 148 | 100.0% | 100.0% | 40.0% |  |
| R02 | MORB Sec. 148 | MORB Sec. 148, MORB App. 75 | MORB Sec. 148 | 100.0% | 100.0% | 5.3% |  |
| R03 | MORB Sec. 148 | MORB Sec. 148 | MORB Sec. 148 | 100.0% | 100.0% | 10.7% |  |
| R04 | MORB Sec. 148 | MORB Sec. 148, MORB App. 75 | MORB Sec. 148 | 100.0% | 100.0% | 0.0% |  |
| R05 | MORB Sec. 148 | MORB Sec. 148, MORB Sec. 154, MORB App. 79 | MORB App. 79 | 100.0% | 100.0% | 0.0% |  |
| R06 | MORB Sec. 148 | MORB Sec. 148, MORB Sec. 153, MORB App. 103 | MORB Sec. 148 | 100.0% | 100.0% | 11.8% |  |
| R07 | MORB Sec. 148, MORB App. 74, MORB App. 75, MORB App. 76, MORB App. 77, MORB App. 78, MORB App. 79 | MORB Sec. 142, MORB Sec. 143, MORB Sec. 155 | MORB Sec. 143 | 0.0% | 100.0% | 7.7% |  |
| R08 | MORB Sec. 149 | MORB Sec. 149, MORB Sec. 151 | MORB Sec. 149 | 100.0% | 100.0% | 17.6% |  |
| R09 | MORB App. 75 | MORB Sec. 148, MORB App. 75 | MORB Sec. 148 | 100.0% | 100.0% | 53.8% |  |
| R10 | MORB App. 75 | MORB Sec. 148, MORB App. 75 | MORB App. 75 | 100.0% | 100.0% | 58.3% |  |
| R11 | MORB App. 75 | MORB App. 75 | MORB App. 75 | 100.0% | 100.0% | 6.7% |  |
| R12 | MORB App. 74 | MORB Sec. 143, MORB Sec. 148, MORB App. 74 | MORB App. 74 | 100.0% | 100.0% | 28.0% |  |
| R13 | MORB App. 76 | MORB Sec. 146, MORB Sec. 148, MORB App. 76 | MORB App. 76 | 100.0% | 100.0% | 36.4% |  |
| R14 | MORB App. 77 | MORB Sec. 146, MORB Sec. 153, MORB App. 75, MORB App. 77 | MORB Sec. 146 | 100.0% | 100.0% | 5.9% |  |
| R15 | MORB App. 78 | MORB App. 78, MORB App. 103 | MORB App. 78 | 100.0% | 100.0% | 12.5% |  |
| R16 | MORB App. 78 | MORB Sec. 148, MORB App. 78, MORB App. 103 | MORB App. 78 | 100.0% | 100.0% | 5.3% |  |
| R17 | MORB App. 103 | MORB Sec. 148, MORB App. 78, MORB App. 103 | MORB App. 103 | 100.0% | 100.0% | 11.8% |  |
| R18 | MORB App. 79 | MORB Sec. 151, MORB App. 79 | MORB App. 79 | 100.0% | 100.0% | 19.2% |  |
| R19 | MORB App. 113 | MORB Sec. 148, MORB App. 113 | MORB App. 113 | 100.0% | 100.0% | 64.7% |  |
| R20 | RA 10173 Sec. 20 | RA 10173 Sec. 7, RA 10173 Sec. 11, RA 10173 Sec. 14, RA 10173 Sec. 16, RA 10173 Sec. 20, RA 10173 Sec. 21 | RA 10173 Sec. 20 | 100.0% | 100.0% | 56.5% |  |
| R21 | RA 10173 Sec. 20 | RA 10173 Sec. 13, RA 10173 Sec. 16, RA 10173 Sec. 20 | RA 10173 Sec. 20 | 100.0% | 100.0% | 15.4% |  |
| R22 | RA 10173 Sec. 30 | RA 10173 Sec. 13, RA 10173 Sec. 16, RA 10173 Sec. 20, RA 10173 Sec. 25 | RA 10173 Sec. 20 | 0.0% | 100.0% | 9.5% |  |
| R23 | MORB Sec. 148, RA 10173 Sec. 20 | MORB Sec. 148, MORB App. 79, RA 10173 Sec. 3, RA 10173 Sec. 20 | MORB Sec. 148 | 100.0% | 100.0% | 11.4% |  |
| R24 | RA 10173 Sec. 21, RA 10173 Sec. 20, MORB App. 78 | MORB App. 78, MORB App. 103, RA 10173 Sec. 3, RA 10173 Sec. 7 | MORB App. 78 | 33.3% | 100.0% | 17.1% |  |
| R25 | RA 10173 Sec. 11, RA 10173 Sec. 16 | RA 10173 Sec. 13, RA 10173 Sec. 3, RA 10173 Sec. 11, RA 10173 Sec. 12, RA 10173 Sec. 16 | RA 10173 Sec. 13 | 100.0% | 100.0% | 28.6% |  |
| U01 | (unanswerable) |  |  | – | – | – | abstained: yes |
| U02 | (unanswerable) | MORB Sec. 142, MORB Sec. 145, MORB Sec. 153, MORB Sec. 155 |  | – | – | – | abstained: yes |