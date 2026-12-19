# Architecture

## 1. System overview

```mermaid
flowchart LR
  U[Browser] -->|HTTPS, httpOnly session cookie| P[proxy.ts<br/>session gate]
  P --> RSC[Server Components<br/>45 pages]
  P --> SA[Server Actions<br/>zod-validated, permission-checked, audited]
  P --> API[Route handlers<br/>exports, health]
  RSC --> M[KPI engine<br/>metrics.ts / dashboard.ts]
  SA --> ORCH[Agent orchestrator]
  ORCH --> G[Guardrails<br/>PII mask, injection, scope, escalation]
  ORCH --> LLM[(LLM provider<br/>mock / Claude API / Bedrock)]
  ORCH --> T[Tools<br/>20 read-only tools + delegate]
  T --> RAG[Hybrid retrieval<br/>pgvector + full-text + section boost]
  T --> DB[(Postgres 16 + pgvector<br/>58 models)]
  ORCH --> CH[Audit Challenger<br/>deterministic grounding check]
  M --> DB
  SA --> DB
  API --> X[Exporters<br/>PDF, DOCX, XLSX, PPTX]
  J[jobs.ts<br/>expire, snapshot, sync] --> DB
```

| Layer | Technology |
|---|---|
| UI | Next.js 16 App Router, React 19, Tailwind 4, Lucide icons, TanStack Table, Recharts, React Flow |
| Server | Server Components for reads, Server Actions for writes (zod validation, `requireUser(permission)`, `audit()`), route handlers for file exports |
| Data | Postgres 16, Prisma 7 (pg adapter), pgvector HNSW index, GIN full-text index |
| AI | Provider interface with three implementations: `MockProvider` (deterministic, offline), `AnthropicProvider` (Claude API, `claude-opus-5-5`), `BedrockProvider` (AWS) |
| Auth | jose HS256 JWT in an httpOnly cookie; OIDC configuration stub for Entra ID (Phase 5) |
| Jobs | `scripts/jobs.ts` run by cron in Phase 1; Redis-backed queue in Phase 5 |

## 2. Data model

58 Prisma models in `prisma/schema.prisma`. Core relationships:

```mermaid
erDiagram
  Organization ||--o{ Department : has
  Department ||--o{ User : employs
  Role ||--o{ User : grants
  BusinessService ||--o{ Asset : runs_on
  Asset ||--o{ AssetDependency : depends
  Asset ||--o{ Vulnerability : has
  Asset ||--o{ CoverageCell : protected_by
  SecurityCapability ||--o{ CoverageCell : measured_in
  SecurityProduct ||--o{ ProductCapability : provides
  SecurityCapability ||--o{ ProductCapability : provided_by
  Vendor ||--o{ Contract : signs
  Vendor ||--o{ SecurityProduct : sells
  Framework ||--o{ FrameworkRequirement : contains
  SecurityControl ||--o{ ControlMapping : maps_to
  FrameworkRequirement ||--o{ ControlMapping : mapped_by
  SecurityControl ||--o{ ControlAssessment : assessed
  RegulatoryObligation }o--o{ Evidence : proven_by
  Finding ||--o{ FindingAsset : affects
  Finding ||--o{ RemediationTask : fixed_by
  Risk ||--o{ RiskHistory : changes
  Risk ||--o{ RiskAcceptance : accepted_via
  RiskAcceptance ||--o{ ApprovalStep : approved_through
  Investment ||--o{ RoadmapItem : delivered_by
  Document ||--o{ DocumentChunk : split_into
  AiAgent ||--o{ AgentExecution : runs
  AiConversation ||--o{ AiMessage : contains
  AgentExecution ||--o{ AgentFinding : produces
  User ||--o{ AuditLog : acts
```

Other models: Incident, ThreatIntel, DetectionCoverage, SecurityTest, AuditFinding, Policy, DataProcessingActivity, BcpPlan, AiUseCase, MaturityAssessment, BudgetLine, RoadmapItem, MetricSnapshot, Report, Notification, Integration, SlaPolicy, WorkflowConfig, SystemSetting.

Design rules: money is stored in PHP as decimals; financial inputs a human has not supplied stay null (never estimated), and ranges (low, base, high) are derived at calculation time; every dashboard number is a query over these tables; `MetricSnapshot` holds monthly history so "previous" and trend values are not invented; no customer financial records exist in the schema.

## 3. Agent architecture

```mermaid
sequenceDiagram
  participant U as User
  participant G as Guardrails
  participant D as Deputy CISO
  participant R as Reviewers (GRC, Privacy, Third-Party, ...)
  participant T as Tools
  participant C as Audit Challenger
  U->>G: question
  G-->>U: refuse / escalate / clarify (if triggered)
  G->>D: masked question
  D->>T: search_regulations, query_* , score_risk, calc_ale_rosi
  D->>R: delegate(sub-question)
  R->>T: own tool calls (scoped to user's permissions)
  R-->>D: structured findings
  D->>D: consolidate duplicate findings
  D->>C: draft output
  C-->>D: strip unretrieved citations, downgrade unsupported findings
  D-->>U: answer + findings + citations + trace
```

- **Agents:** 19 definitions in `src/lib/agents.ts` (Deputy CISO plus GRC, SOC, Incident Response, AppSec, Infrastructure, Cloud, Offensive Security, Identity, Data Privacy, Third-Party, AI Security, Resilience, Architecture, Vulnerability Management, Threat Intelligence, Investment, Audit, Culture). Each has a role, focus and an allow-list of tools.
- **Tools:** `search_regulations`, `get_section`, `score_risk`, `calc_ale_rosi`, and read-only queries (`query_findings`, `query_risks`, `query_vulnerabilities`, `query_coverage`, `query_tools`, `query_compliance`, `query_vendors`, `query_privacy`, `query_incidents`, `query_threats`, `query_audit`, `query_bcp`, `query_ai_use_cases`, `query_budget`, `query_metrics`), plus `delegate` for the Deputy CISO. No tool writes.
- **Limits:** at most 8 tool calls per agent run, one level of delegation, structured output validated with zod.
- **Output schema:** `answer`, `label`, `findings[]` (title, label, detail, citations, recommendation), `missingEvidence[]`, `decisionsForCiso[]`, `action` (ANSWER, CLARIFY, ESCALATE, REFUSE).
- **Human in the loop:** an agent finding becomes a remediation task only when a human approves it in the Agent Center; approval writes an `ApprovalStep` and the audit log.
- **Prompt variants:** A (original broad concept prompt), B (scoped role prompt with tool and citation rules), C (B plus one worked example); all share one output schema. See `src/server/ai/prompts.ts`.

### Retrieval

- Chunking follows the regulation's own structure (MORB sections, appendix headings, DPA sections) so each chunk has a citable `sectionRef`.
- v1 baseline: vector only. v2 (default): vector + Postgres full-text fused by reciprocal rank, exact section-reference boost, and query focusing that drops PII placeholders and filler.
- Access control is applied inside the SQL query (classification and department), not after retrieval.
- Retrieved text is wrapped in `<untrusted_document>` tags; chunks that look like instructions are flagged at ingestion.

## 4. Navigation map

| Group | Pages |
|---|---|
| Executive | Executive Overview, AI Deputy CISO, Enterprise Risk Dashboard, Security Maturity, Board Reporting |
| Security Operations | SOC Dashboard, Incident Management, Threat Intelligence, Vulnerability Management, Detection Coverage, Security Testing Assurance |
| Security Engineering | Infrastructure, Cloud, Application, API, Identity and Access Management, Endpoint, Network, Security Architecture, AI Security |
| Governance | Risk Register, Compliance Center, Audit Management, Policy Management, Data Privacy, Third-Party Risk, Risk Acceptance, Business Continuity |
| Security Management | Security Tool Inventory, Security Coverage Matrix, Security Gap Analysis, Security Investments, Budget Management, Security Roadmap, Team Performance |
| Intelligence | AI Agent Center, Knowledge Base, Reports, Integrations, Activity Logs |
| Administration | Users, Roles and Permissions, Workflows, SLA Policies, System Settings |

45 pages in total (`src/lib/nav.ts`), plus detail pages for vulnerabilities, risks, risk acceptances, tools, findings, investments, agents, executions and reports, and a global search page. The sidebar only shows pages the user's role can open.

## 5. Deployment

- **Local:** `docker compose up` (pgvector image + app).
- **AWS (Phase 5 target):** ECS Fargate or App Runner for the app, RDS Postgres 16 with pgvector, Secrets Manager for `SESSION_SECRET` and keys, Bedrock in `ap-southeast-1` via the provider abstraction, ElastiCache Redis for jobs, CloudWatch for logs. No AWS resources are created in Phase 1.
