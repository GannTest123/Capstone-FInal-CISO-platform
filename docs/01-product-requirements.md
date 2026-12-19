# Product requirements: CISO Command Center

Status: Phase 1 (capstone build). All data is synthetic.

## 1. Problem and users

A bank CISO answers to the board and to BSP examiners with evidence scattered over a risk register, scanners, audit trackers, vendor files and spreadsheets. Preparing a board pack or an examination-readiness view takes days and the numbers are often stale or hand-typed.

**Primary user:** the CISO and Deputy CISO. **Secondary:** GRC, DPO, SOC, vulnerability, architecture and audit staff, business risk owners, and board members (read-only).

**Goal:** one place where every security number is computed from records, every AI answer cites a regulation section or a record ID, and humans approve anything consequential.

## 2. Scope

**Graded AI core (capstone):** the AI Deputy CISO orchestrator, specialist reviewers (GRC, Data Privacy, Third-Party and 15 others as delegates), five core tools (`search_regulations`, `get_section`, `score_risk`, `calc_ale_rosi`, risk register queries) plus 15 read-only data tools, the Audit Challenger, guardrails and the evaluation harness.

**Platform context:** 45 navigation pages in 7 groups, executive dashboard, workflows and exports, so the agents have realistic records to reason over.

**Out of scope for Phase 1:** production integrations, enterprise SSO, real customer data, autonomous actions by agents.

## 3. Functional requirements

| ID | Requirement | Status |
|---|---|---|
| FR-01 | Users sign in; sessions expire after 8 hours; failed logins are rate-limited and audited | Done |
| FR-02 | 16 roles; every page, server action and API route checks permissions on the server | Done |
| FR-03 | Department scoping and document classification limit what records and documents a user (and the agents acting for them) can see | Done |
| FR-04 | Executive dashboard: 10 KPIs, each with current, previous, trend, target, freshness, source and drill-down, all computed from the database | Done |
| FR-05 | 12 dashboard charts with drill-down links and a table view | Done |
| FR-06 | AI briefing on the dashboard whose every bullet carries record IDs | Done |
| FR-07 | Chat with the Deputy CISO or any of 19 agents; side-by-side multi-agent comparison; saved conversations; execution traces | Done |
| FR-08 | Agents are advisory and read-only. A recommended task is created only after a human approves the agent finding | Done |
| FR-09 | Answers label findings CONFIRMED, SUSPECTED, UNKNOWN or NOT_APPLICABLE and cite regulation chunks or record IDs; unsupported claims are downgraded by the Audit Challenger | Done |
| FR-10 | RAG returns UNKNOWN / "not in my sources" when evidence is insufficient; retrieved text is wrapped as untrusted data | Done |
| FR-11 | Knowledge base upload (PDF, DOCX, XLSX, TXT, MD) with classification, versioning and duplicate detection | Done |
| FR-12 | Risk register with 5x5 scoring (inherent and residual), history and heatmap | Done |
| FR-13 | Risk acceptance workflow: submit, security review, risk review, business approval, periodic review; maximum 12 months; nobody approves their own request | Done |
| FR-14 | Vulnerability management with a configurable SLA (default 5 business days for critical), CSV import, remediation and independent verification | Done |
| FR-15 | Security tool inventory with KEEP / OPTIMIZE / EXPAND / CONSOLIDATE / REPLACE / RETIRE / INVESTIGATE recommendations; coverage matrix with Green/Amber/Red/Gray/Blue states | Done |
| FR-16 | Gap analysis findings that close only after validation | Done |
| FR-17 | Investments in PHP with ALE, ROSI and TCO ranges; missing inputs are listed, never estimated; proposals export to PDF and DOCX | Done |
| FR-18 | Board and management reports (10 types) composed from records; draft, review, approval by someone other than the author; export to PDF, DOCX, XLSX, PPTX | Done |
| FR-19 | Architecture view (React Flow) with trust zones and control overlays | Done |
| FR-20 | Maturity on an internal 0–5 scale plus Unknown, explicitly not an official NIST score | Done |
| FR-21 | Admin: users, role permissions (with lockout and separation-of-duties guards), workflows, SLA policy, settings | Done |
| FR-22 | Integrations page with 10 read-only adapters | Mock only (Phase 5 for live) |
| FR-23 | Enterprise SSO (OIDC / Entra ID) | Not implemented (Phase 5) |
| FR-24 | Global search and command palette | Done |
| FR-25 | Audit log of every change and every agent run | Done |

## 4. Non-functional requirements

| ID | Requirement | How it is met |
|---|---|---|
| NFR-01 Security | No credentials in code; keys never reach the browser; httpOnly signed session cookie; CSP and security headers | `.env` only, server-only modules, `next.config.ts` headers |
| NFR-02 Privacy | No raw customer financial data; PII masked before it is stored or sent to a model | Synthetic seed; `maskPii` on every chat input |
| NFR-03 Honesty | No hardcoded dashboard numbers, no fake buttons; unfinished features labelled | KPI engine in `src/server/metrics.ts`; mock adapters and SSO labelled as such |
| NFR-04 Licensing | Only public regulatory text in the corpus | `corpus/` holds MORB and RA 10173 only |
| NFR-05 Performance | Pages render under 1 s on the seeded data set locally; retrieval p50 under 50 ms | Measured: retrieval p50 15 ms (hash embeddings) |
| NFR-06 Accessibility | Keyboard navigation, labelled controls, table view for every chart, dark and light themes | Chart table toggle, ⌘K palette |
| NFR-07 Portability | Runs offline in mock mode; Docker image; AWS-ready provider abstraction (Bedrock) | `docker-compose.yml`, `providers.ts` |
| NFR-08 Observability | Every agent run stores a step trace, tokens, latency and cost | `AgentExecution` table, trace page |

## 5. Acceptance criteria

1. A new user can run the quick start and sign in within 15 minutes, with no API key.
2. Every KPI tile links to the records it was computed from, and changing a record changes the tile.
3. Asking the Deputy CISO "What are our current BSP examination readiness gaps?" returns findings that cite MORB sections and record IDs, shows which reviewers were consulted, and has a trace.
4. Asking about a framework outside the corpus returns "not in my sources" rather than invented requirements.
5. Asking an agent to accept a risk or close a finding returns an escalation, not an action.
6. A user cannot approve their own risk acceptance or their own report (verified in unit tests and in the browser).
7. A SOC Analyst opening the budget page is sent to the Forbidden page.
8. The investment calculator refuses to compute ROSI until all inputs are supplied.
9. Report exports open in Word, Excel, PowerPoint and a PDF reader and say SYNTHETIC.
10. `npm test`, `npm run typecheck`, `npm run lint` and `npm run build` pass.
11. The evaluation harness reproduces the before/after tables in `docs/evaluation/`.
