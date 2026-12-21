# Hosting on Vercel and Supabase

The app runs on Vercel and the database on Supabase. Both have free plans. Docker stays the way to run it locally.

**Never paste keys or passwords into chat or commit them.** Enter them only in the places named below.

## 1. Create the database (Supabase)

1. Create a project on the Free plan and save the database password. Note its region: the function region in `vercel.json` should match it. It is set to `fra1` (Frankfurt) for a Supabase project in Central EU (`eu-central-1`).
2. In the project, choose **Connect** and copy two connection strings:
   - **Session pooler** (port 5432), used once from your PC to set up the data.
   - **Transaction pooler** (port 6543), used by the app on Vercel.
3. Put your password into each string. If it has symbols such as `@`, `#` or `/`, they must be URL-encoded; a letters-and-numbers password avoids this.
4. Add `?uselibpqcompat=true&sslmode=require` to the end of each string. This encrypts the connection. It does not verify the server's certificate.

## 2. Load the data (from your PC, once)

1. In the `ciso-platform` folder, create a file named `.env.hosted` with two lines and **no quotation marks**. Git ignores this file.

   ```
   DATABASE_URL=<session pooler string>
   DEMO_PASSWORD=<a new password, 12 or more characters>
   ```

2. Update the local image, then load the data. **Seeding erases whatever is in that database**, so run it only on the new project.

   ```
   docker compose build app
   docker run --rm --env-file .env.hosted ciso-platform-app sh -c "npx prisma migrate deploy && npx prisma db seed && npx tsx scripts/ingest-corpus.ts"
   ```

`DEMO_PASSWORD` becomes the password of every demo account. The seed refuses a hosted database without it. Share it with graders privately; the hosted login page does not show it.

The migrations turn on row level security for every table, with no policies. That closes Supabase's public Data API, which the app does not use. A later migration that adds a table must also turn it on for that table.

## 3. Create the app (Vercel)

1. Import the GitHub repository. Settings come from `vercel.json`.
2. Add these environment variables before deploying:

   | Name | Value |
   |---|---|
   | `DATABASE_URL` | transaction pooler string |
   | `SESSION_SECRET` | a new random value, 32 or more characters |
   | `AI_PROVIDER` | `openai` |
   | `OPENAI_BASE_URL` | `https://openai.vocareum.com/v1` |
   | `OPENAI_MODEL` | `gpt-4o-mini` |
   | `OPENAI_API_KEY` | the Vocareum key |
   | `AI_DAILY_LIMIT` | most agent runs per day for all users together (default 200) |
   | `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY`, `LANGFUSE_BASE_URL` | optional: Langfuse tracing ([evaluation/tracing.md](evaluation/tracing.md)) |

3. Deploy, open the address, sign in, and ask the AI Deputy CISO one question.

`AI_DAILY_LIMIT` counts agents asked by a user, not the model calls each one makes, and not the Audit Challenger review. Keep the provider's own budget limit in place too.

## Limits to know

- Supabase can pause a free project after about a week of low activity. `vercel.json` calls `/api/health` once a day, which queries the database. This helps but is not a guarantee, so open the site before it is graded.
- Uploads are limited to 4 MB on Vercel (15 MB locally).
- PDFs uploaded on Vercel are read in JavaScript instead of with poppler. Scanned PDFs have no text in either case.
- The optional local embedding model is left out on Vercel. Keep `EMBEDDING_PROVIDER` the same as the one used to load the data.
