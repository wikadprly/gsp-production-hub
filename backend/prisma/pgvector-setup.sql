-- =============================================================================
-- Supabase PostgreSQL + pgvector Setup untuk GSP Apparel Production Hub
-- =============================================================================
-- Jalankan skrip ini pada Supabase SQL Editor (atau PostgreSQL yang memiliki
-- ekstensi pgvector) setelah `prisma migrate deploy` selesai.
--
-- Backend `vector-search.ts` otomatis mendeteksi keberadaan ekstensi `vector`
-- dan kolom `embedding_vec`. Bila aktif, pencarian semantik memakai operator
-- cosine distance native pgvector (`<=>`) dengan indeks HNSW.
-- =============================================================================

-- 1. Aktifkan ekstensi pgvector (tersedia bawaan di Supabase PostgreSQL)
CREATE EXTENSION IF NOT EXISTS vector;

-- 2. Tambahkan kolom vector(64) untuk mode hybrid / 768 untuk Gemini text-embedding-004
--    Secara default selaras dengan dimensi embedding aktif backend (64-dim).
ALTER TABLE "knowledge_documents"
ADD COLUMN IF NOT EXISTS "embedding_vec" vector(64);

-- 3. Sinkronkan vektor yang sudah tersimpan di kolom JSONB ke kolom native pgvector
UPDATE "knowledge_documents"
SET "embedding_vec" = (
  SELECT ('[' || string_agg(elem::text, ',') || ']')::vector(64)
  FROM jsonb_array_elements_text("embedding") AS elem
)
WHERE "embedding" IS NOT NULL
  AND jsonb_typeof("embedding") = 'array'
  AND jsonb_array_length("embedding") = 64
  AND "embedding_vec" IS NULL;

-- 4. Indeks HNSW cosine similarity agar pencarian semantik tetap cepat
CREATE INDEX IF NOT EXISTS "knowledge_documents_embedding_vec_hnsw_idx"
ON "knowledge_documents"
USING hnsw ("embedding_vec" vector_cosine_ops);

-- 5. Fungsi RPC opsional untuk dipanggil via Supabase / SQL langsung
CREATE OR REPLACE FUNCTION match_knowledge_documents(
  query_embedding vector(64),
  match_count int DEFAULT 5
)
RETURNS TABLE (
  id text,
  title text,
  category "KnowledgeCategory",
  content text,
  similarity float
)
LANGUAGE sql STABLE
AS $$
  SELECT
    kd.id,
    kd.title,
    kd.category,
    kd.content,
    1 - (kd.embedding_vec <=> query_embedding) AS similarity
  FROM knowledge_documents kd
  WHERE kd.embedding_vec IS NOT NULL
  ORDER BY kd.embedding_vec <=> query_embedding
  LIMIT match_count;
$$;
