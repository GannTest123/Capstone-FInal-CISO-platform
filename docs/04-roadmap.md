# Roadmap

| Phase | Theme | Contents | Status |
|---|---|---|---|
| 1 | Capstone build (this release) | Schema and synthetic seed; 45 pages; KPI engine; AI Deputy CISO with reviewers, tools, guardrails and Audit Challenger; hybrid RAG over MORB and RA 10173; evaluation harness; workflows (risk acceptance, vulnerabilities, findings, reports, investments); exports; RBAC; Docker | Done (mock AI provider) |
| 1b | Capstone evidence with a real model | Run RAG eval with LLM-as-judge, prompt comparison A/B/C, agents eval on `claude-opus-5-5`; hand-check 20% of judged items; Gann reviews golden answers | Needs API key and Gann's review |
| 2 | Retrieval quality | Semantic embeddings (bge-small locally or Bedrock Titan), re-ranking, multi-section question decomposition (fixes R07 and R22-type misses) | Planned |
| 3 | Framework layer | Add public NIST CSF 2.0 and NIST AI RMF texts to the corpus; bank-owned control mappings; AI Security reviewer promoted to core | Planned (decision pending) |
| 4 | Hardening | CSP nonces; Redis rate limiting; tamper-evident audit log; upload malware scanning; per-user AI budget caps | Planned |
| 5 | Enterprise integration | Entra ID OIDC; live read-only connectors (Jira, Tenable, CrowdStrike, AWS Security Hub, Splunk, Entra); Redis job queue; AWS deployment (ECS, RDS, Bedrock, Secrets Manager) | Planned; needs the bank's approval and a non-production tenant |
