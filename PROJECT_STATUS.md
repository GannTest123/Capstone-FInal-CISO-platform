# Project status

Last updated: 2026-12-20. Phase 1 (capstone build). All data synthetic.

## Summary

Phase 1 is functionally complete. All 45 navigation pages work against a seeded Postgres database, every dashboard number is computed from records, and the AI Deputy CISO answers with citations and traces. The real-model evaluation is done on gpt-4o-mini (course Vocareum gateway): prompt variant B chosen, agents 14/21 → 19/21 after four rounds of fixes, RAG faithfulness 77% → 90.0% and citation accuracy 65% → 80.0% (RAGAS faithfulness 88.3%), abstention on unanswerable questions 0% → 100% (final run v7-B; see `docs/evaluation/README.md`, section 0). Runs v2–v4 used prompt variant C by mistake (the evaluation script's default); every run from v4-B uses B, the app's default. Live at https://ciso-command-center.vercel.app (Vercel + Supabase, Frankfurt; guide: `docs/deployment.md`). RAGAS 0.4.4 evaluation added (`docs/evaluation/ragas.md`) and guardrail screenshots (`docs/evaluation/guardrails.md`).

## Checks (2026-12-19)

| Check | Result |
|---|---|
| `npm run typecheck` | Pass |
| `npm run lint` | Pass (1 warning: TanStack Table is skipped by the React Compiler, expected) |
| `npm test` | 43/43 pass (risk maths, RBAC and separation of duties, guardrails, Audit Challenger, consolidation, chunking, export formula guard) |
| `npm run build` | Pass (all routes dynamic) |
| Page smoke test | All 45 pages and detail routes return 200 for the CISO; admin pages for the admin |
| RBAC | SOC Analyst redirected from budget, vulnerabilities, risk register, admin; auditor read-only and blocked from admin; board limited to executive pages |
| Report workflow (browser) | Deputy CISO drafts and submits; Deputy has no approve button; CISO approves; exports in PDF, DOCX, XLSX, PPTX open correctly |
| Author self-approval (browser) | Blocked with "Separation of duties: the author cannot approve their own report" |
| AI chat (browser) | Deputy CISO delegates to reviewers, returns cited findings, challenger line and trace |
| Real-model evals (gpt-4o-mini) | Final (variant B): agents-real-v7-B 19/21; rag-real-v7-B faithfulness 90.0%, relevancy 95.2%, context recall 92.7%, citation accuracy 80.0%, abstention 100%; ragas-real-v7-B faithfulness 88.3%, recall 96.0%. Earlier runs real-v2 to real-v4 ran on variant C. Prompt comparison: prompts-real-run1 |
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
- **AI core:** orchestrator with delegation and finding consolidation, 20 read-only tools, guardrails, Audit Challenger, mock / Claude API / Bedrock / OpenAI-compatible (Vocareum) providers, prompt variants A/B/C (B default on evidence).
- **RAG:** structure-aware chunking of MORB and RA 10173, hybrid retrieval with access control in SQL, untrusted-content wrapping, abstention gate.
- **Evaluation:** 25+2 golden RAG questions, 21 agent scenarios, retrieval / RAG / agents / prompts suites, before/after results, debugged failure write-up.
- **Delivery:** README, `.env.example`, Dockerfile, docker-compose (pgvector), docs (PRD, architecture, ERD, agent architecture, navigation map, threat model, roadmap, evaluation).

## Remaining items

| Item | Needs |
|---|---|
| Manual check of the LLM judge (5 judged items) | Gann scores `capstone-review/golden-set-and-judge-review.xlsx`, then re-run with `--hand-checked` |
| Remaining agent failures in v7-B: S05 (record-cited sections not fetched), S14 (tool-failure wording) | Next iteration (see evaluation README) |
| Eval tracing (Langfuse or LangSmith, named in the course spec) | Gann creates a Langfuse account; then wire tracing into the orchestrator |
| Grader access to the live site | Gann sends the demo login privately |
| Demo video | Gann, after everything else |
| Review of golden answers | Gann (domain review) |
| Semantic embeddings (`EMBEDDING_PROVIDER=local`) and re-run retrieval eval | Run on Gann's machine (Hugging Face blocked in build container) |
| Enterprise SSO, live integrations, Redis queue, AWS deployment | Phase 5 |

## Known issues and limitations

1. **One run per version** on the real model; a repeat run on identical code (v5-B vs v4-B) moved scores by up to 13 points, so differences under about 10 points are noise (`docs/evaluation/ragas.md`). The mock-provider sections measure the harness only.
2. **Hash embeddings:** lexical retrieval only in this environment.
3. **Relevance vs provenance:** the Audit Challenger confirms that a citation was retrieved, not that it is relevant. Example: an examination-readiness answer quoted MORB Sec. 143.
4. **Judge disagreement:** RAGAS and the project judge disagree on some single answers (R06, R07), so the manual judge review matters.
5. **Multi-section questions** (R07, R24) under-retrieve with k = 6.
6. **Security gaps:** CSP `'unsafe-inline'` scripts, no OIDC, audit log not tamper-evident, no upload malware scan (see `docs/03-security.md`).
7. **Dev-only quirk:** with Turbopack, the very first request to a newly added route can 404; the next request succeeds. Not seen in production builds.
8. Report codes are generated from a row count, so two reports created at the same instant could collide (unique constraint rejects the second); acceptable for the demo.

## Next steps

1. Gann reviews `eval/golden-rag.json` reference answers and scores the judge sample.
2. Fix S05 (let the orchestrator fetch sections that bank records cite) and S14 (tool-failure wording), re-run.
3. Demo video last.
