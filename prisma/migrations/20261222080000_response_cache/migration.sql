-- Response cache for first-turn agent questions. Additive: no existing table changes.
CREATE TABLE "AiResponseCache" (
  "key" TEXT NOT NULL,
  "agentKey" TEXT NOT NULL,
  "content" TEXT NOT NULL,
  "payload" JSONB NOT NULL,
  "executionId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "hits" INTEGER NOT NULL DEFAULT 0,
  "lastHitAt" TIMESTAMP(3),
  CONSTRAINT "AiResponseCache_pkey" PRIMARY KEY ("key")
);
CREATE INDEX "AiResponseCache_expiresAt_idx" ON "AiResponseCache"("expiresAt");

-- Keep the Supabase Data API closed for this table too (see 20261220020000_public_hosting).
ALTER TABLE "AiResponseCache" ENABLE ROW LEVEL SECURITY;
