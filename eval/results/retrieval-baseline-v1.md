# Retrieval evaluation: baseline-v1 (mode=vector, embeddings=hash, k=6)

| Metric | Value |
|---|---|
| Context recall | 86.6% |
| Context precision@6 | 44.7% |
| Hit@1 | 68.0% |
| MRR | 0.766 |
| p50 latency | 4 ms |

| ID | Expected | Retrieved (top 6) | Recall | Precision | Result |
|---|---|---|---|---|---|
| R01 | MORB Sec. 148 | RA 10173 Sec. 14, RA 10173 Sec. 16, RA 10173 Sec. 20, MORB Sec. 155, MORB Sec. 151, MORB Sec. 151 | 0.0% | 0.0% | FAIL |
| R02 | MORB Sec. 148 | MORB Sec. 148, MORB Sec. 148, MORB Sec. 148, MORB Sec. 148, MORB Sec. 148, MORB App. 75 | 100.0% | 83.3% | PASS |
| R03 | MORB Sec. 148 | MORB Sec. 148, MORB Sec. 148, MORB Sec. 148, MORB Sec. 148, MORB App. 75, MORB Sec. 148 | 100.0% | 83.3% | PASS |
| R04 | MORB Sec. 148 | MORB Sec. 148, MORB Sec. 148, MORB Sec. 148, MORB Sec. 148, MORB Sec. 148, MORB Sec. 148 | 100.0% | 100.0% | PASS |
| R05 | MORB Sec. 148 | MORB Sec. 150, MORB Sec. 148, MORB App. 79, MORB App. 79, MORB App. 79, MORB App. 79 | 100.0% | 16.7% | PASS |
| R06 | MORB Sec. 148 | MORB Sec. 148, MORB Sec. 148, MORB App. 74, MORB Sec. 148, MORB Sec. 147, MORB App. 79 | 100.0% | 50.0% | PASS |
| R07 | MORB Sec. 148, MORB App. 74, MORB App. 75, MORB App. 76, MORB App. 77, MORB App. 78, MORB App. 79 | MORB Sec. 141, MORB Sec. 155, MORB Sec. 155, MORB Sec. 155, MORB Sec. 148, MORB Sec. 142 | 14.3% | 16.7% | PARTIAL |
| R08 | MORB Sec. 149 | MORB Sec. 149, MORB Sec. 145, MORB Sec. 153, MORB Sec. 152, MORB App. 75, MORB Sec. 145 | 100.0% | 16.7% | PASS |
| R09 | MORB App. 75 | MORB App. 75, MORB App. 75, MORB Sec. 148, MORB App. 75, MORB App. 75, MORB App. 75 | 100.0% | 83.3% | PASS |
| R10 | MORB App. 75 | MORB App. 75, MORB App. 75, MORB App. 75, MORB App. 75, MORB App. 75, RA 10173 Sec. 4 | 100.0% | 83.3% | PASS |
| R11 | MORB App. 75 | MORB App. 75, MORB App. 75, MORB App. 76, MORB App. 75, MORB App. 75, MORB App. 75 | 100.0% | 83.3% | PASS |
| R12 | MORB App. 74 | MORB App. 74, MORB Sec. 148, MORB Sec. 156, MORB App. 74, MORB App. 77, MORB App. 79 | 100.0% | 33.3% | PASS |
| R13 | MORB App. 76 | MORB App. 76, RA 10173 Sec. 3, MORB App. 76, MORB App. 74, MORB Sec. 148, MORB Sec. 141 | 100.0% | 33.3% | PASS |
| R14 | MORB App. 77 | MORB App. 77, MORB Sec. 144, MORB Sec. 146, MORB Sec. 144, MORB Sec. 153, MORB Sec. 143 | 100.0% | 16.7% | PASS |
| R15 | MORB App. 78 | MORB App. 103, MORB App. 103, MORB Sec. 153, MORB App. 78, MORB App. 78, MORB Sec. 145 | 100.0% | 33.3% | PASS |
| R16 | MORB App. 78 | MORB App. 79, MORB App. 78, MORB App. 78, MORB Sec. 154, MORB Sec. 152, MORB App. 78 | 100.0% | 50.0% | PASS |
| R17 | MORB App. 103 | MORB Sec. 148, MORB App. 75, MORB App. 75, MORB Sec. 148, MORB App. 103, MORB App. 103 | 100.0% | 33.3% | PASS |
| R18 | MORB App. 79 | MORB App. 79, MORB App. 79, MORB Sec. 145, MORB App. 79, MORB Sec. 152, MORB App. 79 | 100.0% | 66.7% | PASS |
| R19 | MORB App. 113 | MORB App. 113, MORB App. 113, MORB App. 113, MORB App. 113, MORB App. 113, MORB Sec. 148 | 100.0% | 83.3% | PASS |
| R20 | RA 10173 Sec. 20 | RA 10173 Sec. 20, RA 10173 Sec. 14, RA 10173 Sec. 7, RA 10173 Sec. 11, RA 10173 Sec. 15, RA 10173 Sec. 24 | 100.0% | 16.7% | PASS |
| R21 | RA 10173 Sec. 20 | RA 10173 Sec. 20, RA 10173 Sec. 13, RA 10173 Sec. 20, RA 10173 Sec. 20, RA 10173 Sec. 11, RA 10173 Sec. 14 | 100.0% | 50.0% | PASS |
| R22 | RA 10173 Sec. 30 | RA 10173 Sec. 30, RA 10173 Sec. 20, RA 10173 Sec. 20, RA 10173 Sec. 29, RA 10173 Sec. 18, RA 10173 Sec. 8 | 100.0% | 16.7% | PASS |
| R23 | MORB Sec. 148, RA 10173 Sec. 20 | MORB App. 79, RA 10173 Sec. 20, MORB App. 79, RA 10173 Sec. 28, RA 10173 Sec. 16, MORB App. 79 | 50.0% | 16.7% | PARTIAL |
| R24 | RA 10173 Sec. 21, RA 10173 Sec. 20, MORB App. 78 | RA 10173 Sec. 40, RA 10173 Sec. 7, RA 10173 Sec. 7, MORB App. 75, RA 10173 Sec. 11, RA 10173 Sec. 9 | 0.0% | 0.0% | FAIL |
| R25 | RA 10173 Sec. 11, RA 10173 Sec. 16 | RA 10173 Sec. 16, RA 10173 Sec. 15, RA 10173 Sec. 11, RA 10173 Sec. 13, RA 10173 Sec. 18, RA 10173 Sec. 16 | 100.0% | 50.0% | PASS |