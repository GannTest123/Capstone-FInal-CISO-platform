# Project status

Last updated: 2026-12-19. Phase 1 (capstone build). All data synthetic.

## Summary

Phase 1 is functionally complete in mock mode. All 45 navigation pages work against a seeded Postgres database, every dashboard number is computed from records, the AI Deputy CISO answers with citations and traces, and the evaluation harness produces before/after evidence. The main open item for the capstone is a run on a real model (prompt comparison, LLM-as-judge), which needs an API key.

## Checks (2026-12-19)

| Check | Result |
|---|---|
| `npm run typecheck` | Pass |
| `npm run lint` | Pass (1 warning: TanStack Table is skipped by the React Compiler, expected) |
| `npm test` | 36/36 pass (risk maths, RBAC and separation of duties, guardrails, Audit Challenger, consolidation, chunking, export formula guard) |
| `npm run build` | Pass (all routes dynamic) |
| Page smoke test | All 45 pages and detail routes return 200 for the CISO; admin pages for the admin |
| RBAC | SOC Analyst redirected from budget, vulnerabilities, risk register, admin; auditor read-only and blocked from admin; board limited to executive pages |
| Report workflow (browser) | Deputy CISO drafts and submits; Deputy has no approve button; CISO approves; exports in PDF, DOCX, XLSX, PPTX open correctly |
| Author self-approval (browser) | Blocked with "Separation of duties: the author cannot approve their own report" |
| AI chat (browser) | Deputy CISO delegates to reviewers, returns cited findings, challenger line and trace |
| Background jobs | `npm run jobs all`: acceptance expiry, monthly KPI snapshot, 10 mock syncs succeed |

## Completed modules

- **Platform:** auth (JWT cookie, rate-limited login, audit), 16 roles with server-side permission checks, department and classification scoping, app shell (collapsible sidebar, breadcrumbs, ⌘K palette, global search, notifications, dark/light theme).
- **Executive:** overview with 10 computed KPIs, 12 charts with drill-down and table view, customisable widgets, cited AI briefing; Deputy CISO chat; enterprise risk; maturity (internal 0–5 + Unknown); board reporting.
- **Operations:** SOC, incidents, threat intel, vulnerabilities (SLA policy, CSV import, remediation with independent verification), detection coverage, security testing.
- **Engineering:** infrastructure, cloud, application, API, IAM, endpoint, network, AI security, React Flow architecture with trust zones.
- **Governance:** risk register (5x5, history, heatmap), compliance (obligations need evidence before COMPLIANT), audit, policies, privacy, third-party, risk acceptance workflow (12-month cap, separation of duties), business continuity.
- **Management:** tool inventory with recommendations, coverage matrix, gap analysis (close only after validation), investments (ALE/ROSI/TCO, missing inputs listed, PDF/DOCX proposals), budget, roadmap, team.
- **Intelligence:** Agent Center (19 agents, configuration, executions with traces, human review of findings), knowledge base upload and versioning, 10 report types with approval and 4 export formats, integrations (mock), activity logs.
- **Admin:** users, role permissions (lockout and separation-of-duties guards), workflows, SLA policies, settings.
- **AI core:** orchestrator with delegation and finding consolidation, 20 read-only tools, guardrails, Audit Challenger, mock / Claude API / Bedrock providers, prompt variants A/B/C.
- **RAG:** structure-aware chunking of MORB and RA 10173, hybrid retrieval with access control in SQL, untrusted-content wrapping, abstention gate.
- **Evaluation:** 25+2 golden RAG questions, 21 agent scenarios, retrieval / RAG / agents / prompts suites, before/after results, debugged failure write-up.
- **Delivery:** README, `.env.example`, Dockerfile, docker-compose (pgvector), docs (PRD, architecture, ERD, agent architecture, navigation map, threat model, roadmap, evaluation).

## Remaining items

| Item | Needs |
|---|---|
| Prompt comparison A/B/C on a real model | Gann's API key (`ant auth login` or `ANTHROPIC_API_KEY`) |
| RAG eval with LLM-as-judge + 20% hand check | Same |
| Agents eval on a real model | Same |
| Review of golden answers | Gann (domain review) |
| Semantic embeddings (`EMBEDDING_PROVIDER=local`) and re-run retrieval eval | Run on Gann's machine (Hugging Face blocked in build container) |
| Fix R22 regression (synonym expansion) | Code change + re-run |
| Enterprise SSO, live integrations, Redis queue, AWS deployment | Phase 5 |

## Known issues and limitations

1. **Mock provider:** agent planning is rule-based; agent eval scores measure the harness, not model judgment.
2. **Hash embeddings:** lexical retrieval only in this environment.
3. **Relevance vs provenance:** the Audit Challenger confirms that a citation was retrieved, not that it is relevant. Example: an examination-readiness answer quoted MORB Sec. 143.
4. **R22 regression:** "breach" synonym expansion (added to fix S19) now misroutes the RA 10173 Sec. 30 question.
5. **Multi-section questions** (R07, R24) under-retrieve with k = 6.
6. **Security gaps:** CSP `'unsafe-inline'` scripts, in-memory rate limiter, no OIDC, audit log not tamper-evident, no upload malware scan (see `docs/03-security.md`).
7. **Dev-only quirk:** with Turbopack, the very first request to a newly added route can 404; the next request succeeds. Not seen in production builds.
8. Report codes are generated from a row count, so two reports created at the same instant could collide (unique constraint rejects the second); acceptable for the demo.

## Next steps

1. Gann runs `npm run eval -- prompts --provider anthropic` and `npm run eval -- rag --mode hybrid --judge anthropic --label judge-v2`, then fills in `docs/evaluation/prompt-comparison.md`.
2. Gann reviews `eval/golden-rag.json` reference answers.
3. Fix R22, re-run retrieval and agent suites.
4. Decide on adding NIST CSF 2.0 / AI RMF public texts and an AI Security reviewer as core (roadmap Phase 3).
5. Choose where the code should live (repository) before anything is pushed.
