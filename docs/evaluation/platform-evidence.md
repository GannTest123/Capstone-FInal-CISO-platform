# Platform evidence: Vercel, Supabase and Langfuse

Screenshots of the three hosted services behind the live site, https://ciso-command-center.vercel.app. They were taken on 2026-12-22 from the owner's dashboards. The browser address bar is cropped off, and no environment variables, API keys or connection strings are shown. All data is synthetic.

| # | Service | What it shows | Screenshot |
|---|---|---|---|
| 1 | Vercel | A production deployment of `main`, built and deployed by Vercel from GitHub. The build log ends with "Build Completed" and "Deployment completed". The commit message names the move of the functions to `fra1`, next to the database. Every push to `main` redeploys the same way. The latest deploy (commit dd9b5ad, 2026-12-22) also passed its health check. | [01](../screenshots/platform/01-vercel-build-and-deploy.jpg) |
| 2 | Supabase | The hosted Postgres project: status Healthy, Central EU (Frankfurt), free Nano compute. | [02](../screenshots/platform/02-supabase-project-healthy.jpg) |
| 3 | Supabase | Table Editor on the live database, showing the `AgentExecution` table. Every agent run on the live site is logged here (11 runs at the time). The table list shows the seeded synthetic bank data model. | [03](../screenshots/platform/03-supabase-table-editor.jpg) |
| 4 | Supabase | Schema Visualizer: the relational model behind the dashboards and agents (AiConversation, AiMessage, AgentExecution, User, AuditFinding and others). | [04](../screenshots/platform/04-supabase-schema.jpg) |
| 5 | Langfuse | Evaluation scores from the real-model traced run `v11-B-traced` (gpt-4o-mini, prompt variant B, 2026-12-21). Each of the 21 agent scenarios has a `scenario_pass` score, and the comment names any failed check. S14 and S19 fail, matching `eval/results/agents-v11-B-traced.md`. | [05](../screenshots/platform/05-langfuse-eval-scores.jpg) |
| 6 | Langfuse | One trace from that run (S21, out of scope): the `agent:DEPUTY_CISO` span with its `guardrail:input` and `challenger:grounding_check` children. The structured output has label `NOT_APPLICABLE` and action `REFUSE`. Tags show the provider (`openai`) and the prompt variant. | [06](../screenshots/platform/06-langfuse-trace-refusal.jpg) |

## How these back the rubric

- **Deployment:** the app runs on Vercel, with Postgres and pgvector on Supabase in the same region. See [deployment.md](../deployment.md).
- **Tracing and evaluation:** Langfuse holds a trace per agent run and the evaluation scores side by side. See [tracing.md](tracing.md).
- **Data and logging:** agent runs and conversations are stored in the hosted database. Row-level security is enabled on every table (migrations `20261220020000_public_hosting` and `20261222080000_response_cache`).
