# Threat model and security architecture

Scope: the Phase 1 application, its database, the AI orchestration layer and the knowledge base. Method: STRIDE per component, plus the OWASP Top 10 for LLM Applications for the AI parts.

## 1. Assets and trust boundaries

| Asset | Why it matters |
|---|---|
| Risk, finding, vulnerability and audit records | Would give an attacker a map of the bank's weaknesses |
| Risk acceptances and approvals | Fraudulent approval hides real risk from the board |
| Knowledge-base documents (classified PUBLIC to RESTRICTED) | Confidential policies and evidence |
| Session secret, API keys | Full impersonation or model-cost abuse |
| Agent outputs shown to executives | Wrong or invented regulatory claims lead to bad decisions |

Trust boundaries: browser ↔ app server; app server ↔ Postgres; app server ↔ LLM provider; uploaded or retrieved document text ↔ the model prompt.

## 2. Threats and controls

| # | Threat (STRIDE / LLM) | Control in Phase 1 | Residual / gap |
|---|---|---|---|
| T1 | Spoofing: stolen or forged session | HS256-signed JWT, httpOnly, SameSite=Lax, 8 h expiry, `SESSION_SECRET` ≥ 32 chars enforced; `proxy.ts` gate on every route | No refresh-token rotation or server-side revocation list |
| T2 | Credential stuffing on login | Rate limit per IP+email, constant-time bcrypt comparison with a dummy hash for unknown users, audited failures | Limits are per IP and email, so a distributed attack is only slowed |
| T3 | Elevation: user calls a server action or URL outside their role | `requirePage(perm)` on every page, `requireUser(perm)` on every action and route handler, department scope in queries | None known; covered by RBAC unit tests |
| T4 | Self-approval / collusion | `canTransitionAcceptance` blocks requesters; named business owner only; report author cannot approve; vulnerability verifier must differ from remediator; admins cannot hold approval permissions | Two colluding users with the right roles can still approve |
| T5 | Tampering: forged form fields | zod schemas on every action; state transitions checked against allowed flow | — |
| T6 | Repudiation | `AuditLog` for every write, login and agent run; `ApprovalStep` per decision | Audit log is in the same database (not WORM) |
| T7 | Information disclosure via AI | Retrieval filters by classification and department inside SQL; agent tools run with the requesting user's scope | — |
| T8 | Prompt injection (LLM01) from the user | Input guardrail refuses injection patterns before any tool call | Pattern-based; a real model adds its own resistance |
| T9 | Indirect prompt injection from documents (LLM01) | Retrieved text wrapped in `<untrusted_document>`; instruction-like chunks flagged at ingestion; system prompt says to treat documents as data | Detection is pattern-based |
| T10 | Hallucinated regulation or numbers (LLM09) | Numbers only from tools (`score_risk`, `calc_ale_rosi`, queries); Audit Challenger removes citations that were not retrieved and downgrades unsupported findings to UNKNOWN; abstention when evidence is weak | Challenger checks provenance, not semantic correctness (see limitation L3 in PROJECT_STATUS) |
| T11 | Excessive agency (LLM06) | All tools are read-only; consequential requests (accept risk, close finding, contact regulator, buy) return ESCALATE; tasks only after human approval | — |
| T12 | Sensitive data to the model (LLM02) | PII masked (email, PH mobile, Luhn-valid cards, TIN, SSS, account numbers) before storage and before the model sees it | Regex-based masking |
| T13 | Unbounded consumption (LLM10) | Max 8 tool calls per run, one delegation level, chat rate limit, token and cost logged per execution | On a real model, a daily cap on agent runs for all users together (`AI_DAILY_LIMIT`); no per-user cap yet |
| T14 | Malicious upload | Extension allow-list, size limit, PDF text extracted by `pdftotext` in a temp dir with a timeout, classification permission check | No antivirus scanning |
| T15 | CSV / formula injection in exports | Cells starting with `= + - @` prefixed with `'` in CSV and XLSX (unit tested) | — |
| T16 | XSS / clickjacking | React escaping, CSP `default-src 'self'`, `frame-ancestors 'none'`, `X-Content-Type-Options`, `Referrer-Policy`, HSTS in production | CSP allows `'unsafe-inline'` scripts (nonces planned) |
| T17 | Secrets exposure | Secrets only in `.env` / secret manager; no `NEXT_PUBLIC_` secrets; `server-only` imports on server modules; `.env` excluded from Docker context and project copy | — |
| T18 | Licensing / content integrity | Corpus limited to public BSP MORB and RA 10173; no proprietary framework text | — |

## 3. Security architecture summary

- **Identity:** local credentials for the demo; OIDC (Entra ID) designed but not implemented (`src/server/auth/oidc.ts`, `OIDC_IMPLEMENTED = false`). The login page says so rather than showing a fake SSO button.
- **Authorisation:** permission strings (`risk:write`, `acceptance:business_approve`, `kb:class:RESTRICTED`, `scope:all`, ...) attached to 16 roles; checked server-side only; the UI hides what the server would refuse anyway.
- **Data protection:** synthetic data only; Postgres access via a single app role; no customer financial records in the schema.
- **AI safety:** guardrails → tool-only numbers → Audit Challenger → human approval. Every run stores its trace for review in the Agent Center.

## 4. Known gaps (tracked in PROJECT_STATUS.md)

1. CSP uses `'unsafe-inline'` for scripts; move to per-request nonces.
2. Rate limits are fixed-window counters in Postgres, shared by all instances; they do not stop distributed attacks.
3. OIDC / Entra ID SSO is not implemented.
4. Integrations are mock adapters over seeded data; no live connectors.
5. Hash embeddings in the container; use `EMBEDDING_PROVIDER=local` or Bedrock for semantic retrieval.
6. Audit log is not tamper-evident; ship to an append-only store in Phase 5.
7. No malware scanning on uploads.
