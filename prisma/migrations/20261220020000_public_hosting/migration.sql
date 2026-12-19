-- Shared rate-limit counters, so limits hold across serverless instances.
CREATE TABLE "RateLimit" (
  "key" TEXT NOT NULL,
  "count" INTEGER NOT NULL,
  "resetAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "RateLimit_pkey" PRIMARY KEY ("key")
);
CREATE INDEX "RateLimit_resetAt_idx" ON "RateLimit"("resetAt");

-- Supabase publishes every table in "public" through its Data API. The app never uses that API:
-- it connects as the table owner, which row level security does not restrict. Enabling RLS with
-- no policies therefore closes the API without affecting the app. Later migrations that add
-- tables must enable RLS on them too.
DO $$
DECLARE t record;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = current_schema() LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t.tablename);
  END LOOP;
END $$;
