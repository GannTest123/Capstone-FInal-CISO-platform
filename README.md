# CISO Command Center (AI Deputy CISO)

A cybersecurity operations platform for a **fictional** Philippine bank, built for the Week 23 GenAI capstone. The graded AI core is the **AI Deputy CISO**: an orchestrator that delegates to specialist reviewers, uses tools for every number it quotes, cites the BSP Manual of Regulations for Banks (MORB) and the Data Privacy Act (RA 10173), and is checked by a deterministic Audit Challenger. The platform around it (45 pages, dashboards, workflows, exports) gives the agents realistic records to reason over.

> **All data is synthetic.** Every person, system, vendor, finding and amount is invented and labelled SYNTHETIC in the UI and in exports. No production systems are connected.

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

## Content and licensing

Only public regulatory texts are in `corpus/`: BSP MORB 2023 (Part 1 Ch. 4 risk management, Appendices 74–79, 103, 113) and RA 10173. Proprietary framework content (ISACA, ISC2, ISO, PCI, NIST excerpts) is **not** included; the framework library stores names and the bank's own mappings only, and agents answer "not in my sources" for frameworks outside the corpus.

The visual design follows [Vision UI Dashboard React](https://github.com/creativetimofficial/vision-ui-dashboard-react) (MIT licence, © 2021 Creative Tim, design by Simmmple): its palette, gradients and card styling are re-implemented as Tailwind tokens in `src/app/globals.css`. No Vision UI source code or images are copied. The font is Plus Jakarta Sans (SIL Open Font Licence) via `@fontsource-variable/plus-jakarta-sans`.
