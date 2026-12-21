# Retrieval evaluation: v3-hybrid (mode=hybrid, embeddings=hash, k=6)

| Metric | Value |
|---|---|
| Context recall | 93.3% |
| Context precision@6 | 57.3% |
| Hit@1 | 76.0% |
| MRR | 0.843 |
| p50 latency | 14 ms |

| ID | Expected | Retrieved (top 6) | Recall | Precision | Result |
|---|---|---|---|---|---|
| R01 | MORB Sec. 148 | MORB Sec. 148, MORB Sec. 148, MORB Sec. 145, MORB Sec. 148, MORB Sec. 148, MORB Sec. 145 | 100.0% | 66.7% | PASS |
| R02 | MORB Sec. 148 | MORB Sec. 148, MORB Sec. 148, MORB Sec. 148, MORB Sec. 148, MORB Sec. 148, MORB App. 75 | 100.0% | 83.3% | PASS |
| R03 | MORB Sec. 148 | MORB Sec. 148, MORB Sec. 148, MORB Sec. 148, MORB Sec. 148, MORB Sec. 148, MORB Sec. 148 | 100.0% | 100.0% | PASS |
| R04 | MORB Sec. 148 | MORB Sec. 148, MORB Sec. 148, MORB Sec. 148, MORB Sec. 148, MORB Sec. 148, MORB App. 75 | 100.0% | 83.3% | PASS |
| R05 | MORB Sec. 148 | MORB App. 79, MORB App. 79, MORB Sec. 148, MORB Sec. 154, MORB App. 79, MORB Sec. 148 | 100.0% | 33.3% | PASS |
| R06 | MORB Sec. 148 | MORB Sec. 148, MORB Sec. 148, MORB Sec. 148, MORB Sec. 153, MORB App. 103, MORB Sec. 148 | 100.0% | 66.7% | PASS |
| R07 | MORB Sec. 148, MORB App. 74, MORB App. 75, MORB App. 76, MORB App. 77, MORB App. 78, MORB App. 79 | MORB Sec. 143, MORB Sec. 142, MORB Sec. 155, MORB Sec. 142, MORB Sec. 142, MORB Sec. 143 | 0.0% | 0.0% | FAIL |
| R08 | MORB Sec. 149 | MORB Sec. 149, MORB Sec. 151, MORB Sec. 149, MORB Sec. 151, MORB Sec. 151, MORB Sec. 151 | 100.0% | 33.3% | PASS |
| R09 | MORB App. 75 | MORB Sec. 148, MORB App. 75, MORB App. 75, MORB App. 75, MORB App. 75, MORB App. 75 | 100.0% | 83.3% | PASS |
| R10 | MORB App. 75 | MORB App. 75, MORB App. 75, MORB App. 75, MORB Sec. 148, MORB App. 75, MORB App. 75 | 100.0% | 83.3% | PASS |
| R11 | MORB App. 75 | MORB App. 75, MORB App. 75, MORB App. 75, MORB App. 75, MORB App. 75, MORB App. 75 | 100.0% | 100.0% | PASS |
| R12 | MORB App. 74 | MORB App. 74, MORB App. 74, MORB Sec. 148, MORB App. 74, MORB Sec. 143, MORB App. 74 | 100.0% | 66.7% | PASS |
| R13 | MORB App. 76 | MORB App. 76, MORB App. 76, MORB App. 76, MORB Sec. 146, MORB Sec. 148, RA 10173 Sec. 3 | 100.0% | 50.0% | PASS |
| R14 | MORB App. 77 | MORB Sec. 146, MORB App. 77, MORB Sec. 153, MORB Sec. 153, MORB App. 75, MORB App. 77 | 100.0% | 33.3% | PASS |
| R15 | MORB App. 78 | MORB App. 78, MORB App. 78, MORB App. 78, MORB App. 103, MORB App. 103, MORB App. 103 | 100.0% | 50.0% | PASS |
| R16 | MORB App. 78 | MORB App. 78, MORB App. 103, MORB App. 78, MORB Sec. 148, MORB App. 103, MORB App. 78 | 100.0% | 50.0% | PASS |
| R17 | MORB App. 103 | MORB App. 103, MORB App. 103, MORB App. 78, MORB Sec. 148, MORB App. 78, MORB App. 103 | 100.0% | 50.0% | PASS |
| R18 | MORB App. 79 | MORB App. 79, MORB App. 79, MORB App. 79, MORB App. 79, MORB Sec. 151, MORB App. 79 | 100.0% | 83.3% | PASS |
| R19 | MORB App. 113 | MORB App. 113, MORB App. 113, MORB App. 113, MORB App. 113, MORB App. 113, MORB Sec. 148 | 100.0% | 83.3% | PASS |
| R20 | RA 10173 Sec. 20 | RA 10173 Sec. 20, RA 10173 Sec. 7, RA 10173 Sec. 16, RA 10173 Sec. 3, MORB App. 75, RA 10173 Sec. 20 | 100.0% | 33.3% | PASS |
| R21 | RA 10173 Sec. 20 | RA 10173 Sec. 20, RA 10173 Sec. 20, RA 10173 Sec. 16, RA 10173 Sec. 16, RA 10173 Sec. 13, RA 10173 Sec. 20 | 100.0% | 50.0% | PASS |
| R22 | RA 10173 Sec. 30 | RA 10173 Sec. 20, RA 10173 Sec. 20, RA 10173 Sec. 27, RA 10173 Sec. 30, RA 10173 Sec. 28, RA 10173 Sec. 26 | 100.0% | 16.7% | PASS |
| R23 | MORB Sec. 148, RA 10173 Sec. 20 | MORB Sec. 148, RA 10173 Sec. 20, MORB Sec. 148, RA 10173 Sec. 3, RA 10173 Sec. 20, MORB App. 79 | 100.0% | 66.7% | PASS |
| R24 | RA 10173 Sec. 21, RA 10173 Sec. 20, MORB App. 78 | MORB App. 78, MORB App. 103, RA 10173 Sec. 3, MORB App. 103, RA 10173 Sec. 7, MORB App. 103 | 33.3% | 16.7% | PARTIAL |
| R25 | RA 10173 Sec. 11, RA 10173 Sec. 16 | RA 10173 Sec. 13, RA 10173 Sec. 11, RA 10173 Sec. 3, RA 10173 Sec. 16, RA 10173 Sec. 16, RA 10173 Sec. 12 | 100.0% | 50.0% | PASS |