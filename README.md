# CISO Command Center (AI Deputy CISO)

A cybersecurity operations platform for a **fictional** Philippine bank, built for the Week 23 GenAI capstone. The graded AI core is the **AI Deputy CISO**: an orchestrator that delegates to specialist reviewers, uses tools for every number it quotes, cites the BSP Manual of Regulations for Banks (MORB) and the Data Privacy Act (RA 10173), and is checked by a deterministic Audit Challenger. The platform around it (45 pages, dashboards, workflows, exports) gives the agents realistic records to reason over.

> **All data is synthetic.** Every person, system, vendor, finding and amount is invented and labelled SYNTHETIC in the UI and in exports. No production systems are connected.

## The problem and the user

**User:** the Chief Information Security Officer (CISO) of a Philippine bank, and the Deputy CISO, GRC officer and data protection officer who prepare BSP examinations and board reports.

**Workflow and pain:** to answer a regulatory question ("What must we report to the BSP after a vendor's cyber incident, and by when?") the team reads hundreds of pages of the 2023 BSP Manual of Regulations for Banks (MORB) and the Data Privacy Act (RA 10173), then matches them against the bank's risks, findings, vendors and evidence. It takes hours per question, and a wrong citation in front of an examiner is costly.

**Outcome:** answers in seconds that cite the exact section or record, mark unsupported claims as UNKNOWN, list missing evidence, and leave every decision with a person. A general chatbot cannot do this: it has no access to the bank's records, does not limit itself to the regulations, and does not check its own citations.

## The solution

A security operations web app with an **AI Deputy CISO** built in:

- The **Deputy CISO** (orchestrator) plans the answer and delegates to specialist reviewers: **GRC**, **Data Privacy** and **Third-Party** risk (plus 15 other specialist definitions).
- The agents use **20 read-only tools**: regulation search and section lookup over the public MORB and RA 10173 texts, queries over the bank's risk register, findings, vendors, compliance, incidents and budget, risk scoring and ALE/ROSI maths.
- An **Audit Challenger** checks every citation against what was actually retrieved and downgrades unsupported findings to UNKNOWN.
- **Guardrails** block prompt injection and unsafe requests, mask personal data, and escalate decisions that need a human (risk acceptance, spending, closing findings).
- Every run is **traced** (database and Langfuse) with tool calls, tokens, latency and cost.

## Architecture

![Architecture: one request from the CISO through guardrails, the Deputy CISO orchestrator, read-only tools and the Audit Challenger](docs/architecture-diagram.png)

A question passes the input guardrails, then the Deputy CISO runs a tool loop (at most 8 tool calls, one level of delegation). Retrieval is hybrid (vector + Postgres full text, fused by reciprocal rank) and filtered by the user's access rights inside the SQL query. The structured answer goes through the Audit Challenger before it is shown. Details, data model and sequence diagram: [docs/02-architecture.md](docs/02-architecture.md).

## Main features

- **AI Deputy CISO** on its own page and as a floating button on every page; side-by-side comparison of up to 6 agents; saved conversations; an execution trace for every answer.
- **Executive Overview** with KPIs, posture index, risk exposure, charts and a rule-composed briefing; every number is computed from the database and has an ⓘ note with its calculation, source, scope and timestamp.
- **Security operations and governance:** risk register (5x5, heatmap, acceptance workflow with separation of duties), vulnerabilities with SLA tracking, incidents, compliance obligations, vendors, audit findings, security tools and coverage, investments with ALE/ROSI, board reports exported to PDF, DOCX, XLSX and PPTX.
- **Human in the loop:** an agent recommendation becomes a task only when a person approves it; agents cannot write anything.
- **16 roles** with server-side permission checks, department scoping and document classification.

## Agentic capabilities

| Capability | How it works | Evidence |
|---|---|---|
| Planning and delegation | The Deputy CISO splits a question into sub-tasks and delegates them to specialists, then merges duplicate findings | Execution traces ([screenshot](docs/screenshots/logs/02-execution-trace.png)); scenario S05 (must delegate to GRC) in `eval/scenarios.json` |
| Tool use | 20 read-only tools with per-agent allow-lists; every number comes from a tool | Tool-selection scenarios S01–S11 in `eval/scenarios.json`; [docs/02-architecture.md](docs/02-architecture.md) |
| Retrieval (RAG) | Hybrid search over 607 passages of MORB and RA 10173, cited by section | [docs/evaluation/README.md](docs/evaluation/README.md), [ragas.md](docs/evaluation/ragas.md) |
| Self-check | Audit Challenger removes citations that were never retrieved | [failure-case-2.md](docs/evaluation/failure-case-2.md) |
| Clarify, refuse, escalate | Structured `action` field: ANSWER, CLARIFY, ESCALATE, REFUSE | Scenarios S12, S13, S16–S18, S21; [guardrails.md](docs/evaluation/guardrails.md) |
| Memory | Short-term memory of the current conversation (latest 12 messages), reset with "New conversation" | [memory.md](docs/evaluation/memory.md) |
| Caching | First-turn answers cached per access scope; invalidated by age (24 h) or any data change | [caching.md](docs/evaluation/caching.md) |

## Tech stack

Next.js 16 (App Router, server actions) and React 19 · TypeScript · Tailwind CSS 4 · Prisma 7 · PostgreSQL 16 with pgvector (Supabase when hosted) · gpt-4o-mini through the course's OpenAI-compatible gateway (Claude and a deterministic mock provider are also supported) · Langfuse (OpenTelemetry) for tracing · Recharts and React Flow · Vitest · Vercel for hosting · Docker for local runs.

## Live demo

**https://ciso-command-center.vercel.app**

- Hosted on Vercel with a Supabase Postgres database (both in Frankfurt, free tier). Deployment guide: [docs/deployment.md](docs/deployment.md).
- Demo login: graders receive the account and password privately from the author. Credentials are not stored in this repository.
- AI answers use gpt-4o-mini through the course's OpenAI-compatible gateway; retrieval uses hash embeddings.
- Everything on the site is synthetic: the bank, people, vendors, findings and amounts are invented.

## Quick start (local)

Requirements: Node 22, Postgres 16 with pgvector, `pdftotext` (poppler-utils).

```bash
cp .env.example .env              # set SESSION_SECRET (openssl rand -base64 48)
npm install
npm run db:generate
npm run db:migrate                # creates schema + pgvector/GIN/HNSW indexes
npm run db:seed                   # synthetic bank (users, assets, risks, vulns, ...)
npm run ingest                    # chunks + embeds the public MORB / DPA PDFs in corpus/
npm run dev                       # http://localhost:3000
```

Sign in with any demo account below; the password for all of them is `Demo!2026`.

| Email | Role |
|---|---|
| ciso@demo.bank | CISO (the only role that approves reports and investments) |
| deputy@demo.bank | Deputy CISO |
| grc@demo.bank | GRC Officer |
| dpo@demo.bank | Data Protection Officer |
| analyst@demo.bank | SOC Analyst (least-privilege example) |
| auditor@demo.bank | Internal Auditor (read-only) |
| bizowner@demo.bank | Business Risk Owner |
| board@demo.bank | Executive Viewer (board) |
| admin@demo.bank | System Admin (no security approval rights) |

Other accounts: director@, socmgr@, infrasec@, appsec@, architect@, vulnmgr@, assurance@, payowner@ (all `@demo.bank`).

### Docker

```bash
cp .env.example .env              # set SESSION_SECRET
docker compose up --build -d
docker compose exec app npx prisma db seed
docker compose exec app npx tsx scripts/ingest-corpus.ts
```

## Using a real model

The app runs in **mock mode** by default: a deterministic provider that plans tool calls by rules, so every page and the evaluation harness work offline.

To use an OpenAI-compatible gateway (for example the course's Vocareum endpoint), set in `.env`:

```bash
AI_PROVIDER="openai"
OPENAI_BASE_URL="https://openai.vocareum.com/v1"
OPENAI_API_KEY="<your key>"
OPENAI_MODEL="gpt-4o-mini"
```

When running in Docker, apply `.env` changes with `docker compose up -d`.

To use Claude instead:

```bash
ant auth login   # or set ANTHROPIC_API_KEY in .env
# .env: AI_PROVIDER="anthropic"  ANTHROPIC_MODEL="claude-opus-5-5"
```

Keys are read only on the server; nothing is sent to the browser. For better retrieval set `EMBEDDING_PROVIDER="local"` (downloads bge-small once) and re-run `npm run ingest`.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` / `build` / `start` | Next.js dev server / production build / production server |
| `npm test` | Vitest unit tests (risk maths, RBAC separation of duties, guardrails, Audit Challenger, exports) |
| `npm run typecheck`, `npm run lint` | TypeScript and ESLint |
| `npm run eval -- retrieval --mode hybrid --label x` | Retrieval metrics on the golden set |
| `npm run eval -- rag --mode hybrid --label x` | RAG answer metrics (LLM-as-judge runs automatically with a real `--provider`) |
| `npm run eval -- agents --label x` | 21 agent scenarios |
| `npm run eval -- prompts --provider openai` | Prompt variant A/B/C comparison (needs a real model; `anthropic` also works) |
| `npm run ask -- "question"` | Ask the Deputy CISO from the terminal |
| `npx tsx scripts/cache-check.ts` | Measure the response cache (miss vs hit latency, invalidation) against a local database; see `docs/evaluation/caching.md` |
| `npx tsx scripts/langfuse-check.ts` | Check the Langfuse tracing connection (evaluation runs are traced when `LANGFUSE_*` keys are set; see `docs/evaluation/tracing.md`) |
| `npm run jobs [expire\|snapshot\|sync\|all]` | Background jobs: expire risk acceptances, monthly KPI snapshot, mock integration sync |

## Documentation

- [PROJECT_STATUS.md](PROJECT_STATUS.md): what is done, what is not, known issues
- [docs/01-product-requirements.md](docs/01-product-requirements.md): PRD, functional and non-functional requirements, acceptance criteria
- [docs/02-architecture.md](docs/02-architecture.md): system, data model (ERD), agent architecture, navigation map
- [docs/03-security.md](docs/03-security.md): threat model, security architecture, known gaps
- [docs/04-roadmap.md](docs/04-roadmap.md): phases
- [docs/deployment.md](docs/deployment.md): hosting on Vercel and Supabase
- [docs/evaluation/README.md](docs/evaluation/README.md): capstone evidence (before/after, debugged failure, prompt comparison)
- [docs/evaluation/ragas.md](docs/evaluation/ragas.md): RAGAS evaluation of the RAG answers, compared with the project's own judge, and run-to-run variance
- [docs/evaluation/guardrails.md](docs/evaluation/guardrails.md): screenshots of the guardrails (unsafe request, prompt injection, escalation, off-topic)
- [docs/evaluation/memory.md](docs/evaluation/memory.md): memory scope, retention and reset rules, with a multi-turn demonstration
- [docs/evaluation/caching.md](docs/evaluation/caching.md): response cache, invalidation policy and measured latency and cost
- [docs/evaluation/platform-evidence.md](docs/evaluation/platform-evidence.md): screenshots of the Vercel deployment, the Supabase database and Langfuse traces and scores
- [docs/evaluation/tracing.md](docs/evaluation/tracing.md): Langfuse tracing of agent and evaluation runs
- [docs/submission-checklist.md](docs/submission-checklist.md): every Week 24 requirement mapped to its evidence
- [docs/screenshots/](docs/screenshots/): backup screenshots of the app, memory, caching, agent runs, a trace and the activity log; sample logs in [docs/evaluation/logs/](docs/evaluation/logs/)

## Known limitations

- **Targets not met:** faithfulness 85.6% (target 90%), context precision 55.5% (target 60%) and citation accuracy 72.1% (target 85%), means of 3 runs. Single runs vary by about 10 points.
- **Agent scenarios:** 18.3 of 21 on average; S14 (tool-failure wording) fails in every run.
- **The Audit Challenger checks provenance, not relevance:** it confirms a citation was retrieved, not that it is the right section.
- **Retrieval uses hash embeddings** (lexical) in the hosted build; multi-section questions can under-retrieve.
- **One model:** the course key allows only gpt-4o-mini, so results are not tested on other models.
- **Memory and caching:** memory covers the current conversation only; the cache helps only repeated first-turn questions.
- **Synthetic data only:** the bank, people, vendors and figures are invented; integrations are mock adapters; no SSO.
- **Security gaps** listed in [docs/03-security.md](docs/03-security.md) (CSP `unsafe-inline`, audit log not tamper-evident, no upload malware scan).
- **Unsupported use:** legal advice, frameworks outside MORB and RA 10173 (the assistant says "not in my sources"), and any action without a human decision.

## Next steps

1. Raise faithfulness and citation accuracy: a relevance check in the Audit Challenger and section-aware reranking.
2. Use real embeddings (bge or a hosted model) and re-measure context precision.
3. Fix S14 (tool-failure wording) and S05 (fetch sections cited in bank records).
4. Add evaluation scenarios for multi-turn memory.
5. Production hardening: SSO (OIDC), tamper-evident audit log, live integrations behind approval.

## Content and licensing

Only public regulatory texts are in `corpus/`: BSP MORB 2023 (Part 1 Ch. 4 risk management, Appendices 74–79, 103, 113) and RA 10173. Proprietary framework content (ISACA, ISC2, ISO, PCI, NIST excerpts) is **not** included; the framework library stores names and the bank's own mappings only, and agents answer "not in my sources" for frameworks outside the corpus.

The visual design follows [Vision UI Dashboard React](https://github.com/creativetimofficial/vision-ui-dashboard-react) (MIT licence, © 2021 Creative Tim, design by Simmmple): its palette, gradients and card styling are re-implemented as Tailwind tokens in `src/app/globals.css`. No Vision UI source code or images are copied. The font is Plus Jakarta Sans (SIL Open Font Licence) via `@fontsource-variable/plus-jakarta-sans`.
