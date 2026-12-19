-- Full-text search column (generated) and vector index for hybrid retrieval.
ALTER TABLE "DocumentChunk" ADD COLUMN "tsv" tsvector
  GENERATED ALWAYS AS (to_tsvector('english', coalesce("sectionRef", '') || ' ' || coalesce("heading", '') || ' ' || "content")) STORED;
CREATE INDEX "DocumentChunk_tsv_idx" ON "DocumentChunk" USING GIN ("tsv");
CREATE INDEX "DocumentChunk_embedding_idx" ON "DocumentChunk" USING hnsw ("embedding" vector_cosine_ops);
