# Project status

Last updated: 2026-12-21. Phase 1 (capstone build). All data synthetic.

## Summary

Phase 1 is functionally complete. All 45 navigation pages work against a seeded Postgres database, every dashboard number is computed from records, and the AI Deputy CISO answers with citations and traces. The real-model evaluation is done on gpt-4o-mini (course Vocareum gateway): prompt variant B chosen, final results are means of 3 runs on the final code: agents 18.3/21 (every run ≥ 18; S14 fails every run, S05 in 2 of 3), RAG faithfulness 85.6%, answer relevancy 91.2%, context recall 92.2%, context precision 55.5%, citation accuracy 72.1%, abstention 100%; RAGAS faithfulness 87.5%, relevancy 78.5%, precision 72.9%, recall 87.8%. Targets met: recall, abstention, agent scenarios, judge agreement. Not met: faithfulness (90%), context precision (60%), citation accuracy (85%). See `docs/evaluation/README.md`, "Final result". Runs v2–v4 used prompt variant C by mistake (the evaluation script's default); every run from v4-B uses B, the app's default. Live at https://ciso-command-center.vercel.app (Vercel + Supabase, Frankfurt; guide: `docs/deployment.md`). RAGAS 0.4.4 evaluation added (`docs/evaluation/ragas.md`) and guardrail screenshots (`docs/evaluation/guardrails.md`). Langfuse eval tracing: every agent run and evaluation run is traced, with evaluation scores on each trace (`docs/evaluation/tracing.md`). A daily cap on real-model runs (`AI_DAILY_LIMIT`, default 200, stored in the database) limits spending on the public site.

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
| Real-model evals (gpt-4o-mini) | Final (variant B, 3-run means): agents-real v7-B to v9-B 18.3/21; rag-real v8-B to v10-B faithfulness 85.6%, relevancy 91.2%, context recall 92.2%, context precision 55.5%, citation accuracy 72.1%, abstention 100%; ragas-real v8-B to v10-B faithfulness 87.5%, relevancy 78.5%, precision 72.9%, recall 87.8%. Golden set: reference answers reviewed by Gann 2026-12-21 (16 Correct, 11 Needs edit, 0 Wrong; the 11 rewritten from the regulation text). Judge check: Gann scored R03, R09, R14, R20; 4 of 4 agree with the LLM judge within 0.2 (100%, target 80%). Earlier runs real-v2 to real-v4 ran on variant C. Prompt comparison: prompts-real-run1 |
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
| Grader access to the live site | Gann sends the demo login privately |
| Demo video | Gann, after everything else |
| Optional: code fixes for S05 (record-cited sections not fetched) and S14 (tool-failure wording) | Next iteration (see evaluation README) |
| Optional: another round on citation accuracy (72.1%, target 85%) | Next iteration |
| Semantic embeddings (`EMBEDDING_PROVIDER=local`) and re-run retrieval eval | Run on Gann's machine (Hugging Face blocked in build container) |
| Enterprise SSO, live integrations, Redis queue, AWS deployment | Phase 5 |

2026-12-22 (Week 24 review): added a response cache (`docs/evaluation/caching.md`), documented memory and fixed the history window to keep the latest 12 messages (`docs/evaluation/memory.md`), README sections required by the Week 24 brief, backup screenshots and logs.

## Known issues and limitations

1. **Run-to-run variance** on the real model: the final result is a mean of 3 runs, earlier versions are single runs; a repeat run on identical code (v5-B vs v4-B) moved scores by up to 13 points, so differences under about 10 points are noise (`docs/evaluation/ragas.md`). The mock-provider sections measure the harness only.
2. **Hash embeddings:** lexical retrieval only in this environment.
3. **Relevance vs provenance:** the Audit Challenger confirms that a citation was retrieved, not that it is relevant. Example: an examination-readiness answer quoted MORB Sec. 143.
4. **Judge disagreement:** RAGAS and the project judge disagree on some single answers (R06, R07), so the manual judge review matters. That review covered 4 answers, all rated highly by the judge.
5. **Multi-section questions** (R07, R24) under-retrieve with k = 6.
6. **Security gaps:** CSP `'unsafe-inline'` scripts, no OIDC, audit log not tamper-evident, no upload malware scan (see `docs/03-security.md`).
7. **Dev-only quirk:** with Turbopack, the very first request to a newly added route can 404; the next request succeeds. Not seen in production builds.
8. Report codes are generated from a row count, so two reports created at the same instant could collide (unique constraint rejects the second); acceptable for the demo.

## Next steps

1. Gann sends the demo login to the graders with the submission (Week 24: Canvas upload, see `docs/submission-checklist.md`).
2. Optional: fix S05 (let the orchestrator fetch sections that bank records cite) and S14 (tool-failure wording), re-run.
3. Demo video last.
