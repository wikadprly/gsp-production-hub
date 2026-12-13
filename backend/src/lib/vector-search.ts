import { KnowledgeCategory, Prisma } from "@prisma/client";
import { prisma } from "./prisma";

export const EMBEDDING_DIM = 64;

export type VectorSearchStatus = {
  pgvectorInstalled: boolean;
  nativeVectorColumnReady: boolean;
  engine: "pgvector_native" | "postgresql_json_cosine";
  embeddingDim: number;
  documentCount: number;
  recommendation: string;
};

export type KnowledgeSearchResult = {
  id: string;
  title: string;
  category: KnowledgeCategory;
  content: string;
  similarity: number;
  metadata: Record<string, unknown> | null;
  updatedAt: string;
};

const STOPWORDS = new Set([
  "yang",
  "dan",
  "di",
  "ke",
  "dari",
  "untuk",
  "pada",
  "dengan",
  "atau",
  "ini",
  "itu",
  "kak",
  "mas",
  "mbak",
  "halo",
  "permisi",
  "selamat",
  "siang",
  "pagi",
  "sore",
  "malam",
  "mau",
  "bisa",
  "ya",
  "dong",
  "nya",
  "ada",
  "tidak",
  "apa",
]);

function fnv1aHash(token: string, seed = 2166136261): number {
  let hash = seed >>> 0;
  for (let i = 0; i < token.length; i += 1) {
    hash ^= token.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash >>> 0;
}

/**
 * Menghasilkan vektor embedding ternormalisasi (L2 = 1) berbasis unigram + bigram + karakter 3-gram.
 * Bersifat deterministik dan ringan sehingga berjalan tanpa ketergantungan eksternal maupun
 * dapat di-upgrade ke embedding Gemini (768-dim) saat memakai Supabase pgvector.
 */
export function computeTextEmbedding(text: string, dim = EMBEDDING_DIM): number[] {
  const vec = new Array<number>(dim).fill(0);
  const cleaned = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned) return vec;

  const words = cleaned
    .split(" ")
    .filter((w) => w.length >= 2 && !STOPWORDS.has(w));

  const features: Array<{ key: string; weight: number }> = [];
  for (let i = 0; i < words.length; i += 1) {
    const w = words[i];
    features.push({ key: `w:${w}`, weight: 1.5 });
    if (i + 1 < words.length) {
      features.push({ key: `b:${w}_${words[i + 1]}`, weight: 1.2 });
    }
    if (w.length >= 4) {
      for (let j = 0; j <= w.length - 3; j += 1) {
        features.push({ key: `c:${w.slice(j, j + 3)}`, weight: 0.35 });
      }
    }
  }

  for (const { key, weight } of features) {
    const h1 = fnv1aHash(key, 2166136261);
    const h2 = fnv1aHash(key, 1469598103);
    const idx = h1 % dim;
    const sign = (h2 & 1) === 0 ? 1 : -1;
    vec[idx] += sign * weight;
  }

  let normSq = 0;
  for (let i = 0; i < dim; i += 1) {
    normSq += vec[i] * vec[i];
  }
  const norm = Math.sqrt(normSq);
  if (norm > 0) {
    for (let i = 0; i < dim; i += 1) {
      vec[i] = Number((vec[i] / norm).toFixed(6));
    }
  }
  return vec;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

let pgvectorCapabilityCache: {
  checkedAt: number;
  pgvectorInstalled: boolean;
  nativeVectorColumnReady: boolean;
} | null = null;

const CAPABILITY_TTL_MS = 60 * 1000;

export async function inspectPgvectorCapability(forceRefresh = false): Promise<{
  pgvectorInstalled: boolean;
  nativeVectorColumnReady: boolean;
}> {
  const now = Date.now();
  if (
    !forceRefresh &&
    pgvectorCapabilityCache &&
    now - pgvectorCapabilityCache.checkedAt < CAPABILITY_TTL_MS
  ) {
    return {
      pgvectorInstalled: pgvectorCapabilityCache.pgvectorInstalled,
      nativeVectorColumnReady: pgvectorCapabilityCache.nativeVectorColumnReady,
    };
  }

  try {
    const extRows = await prisma.$queryRaw<Array<{ installed: boolean }>>`
      SELECT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'vector') AS installed
    `;
    const pgvectorInstalled = Boolean(extRows[0]?.installed);

    let nativeVectorColumnReady = false;
    if (pgvectorInstalled) {
      const colRows = await prisma.$queryRaw<Array<{ exists: boolean }>>`
        SELECT EXISTS (
          SELECT 1
          FROM information_schema.columns
          WHERE table_schema = 'public'
            AND table_name = 'knowledge_documents'
            AND column_name = 'embedding_vec'
        ) AS exists
      `;
      nativeVectorColumnReady = Boolean(colRows[0]?.exists);
    }

    pgvectorCapabilityCache = {
      checkedAt: now,
      pgvectorInstalled,
      nativeVectorColumnReady,
    };
    return { pgvectorInstalled, nativeVectorColumnReady };
  } catch {
    return { pgvectorInstalled: false, nativeVectorColumnReady: false };
  }
}

export async function getVectorSearchStatus(): Promise<VectorSearchStatus> {
  const [cap, documentCount] = await Promise.all([
    inspectPgvectorCapability(),
    prisma.knowledgeDocument.count(),
  ]);

  const useNative = cap.pgvectorInstalled && cap.nativeVectorColumnReady;
  return {
    pgvectorInstalled: cap.pgvectorInstalled,
    nativeVectorColumnReady: cap.nativeVectorColumnReady,
    engine: useNative ? "pgvector_native" : "postgresql_json_cosine",
    embeddingDim: EMBEDDING_DIM,
    documentCount,
    recommendation: useNative
      ? "Ekstensi pgvector aktif dan indeks HNSW siap dipakai untuk pencarian semantik native."
      : cap.pgvectorInstalled
        ? "Ekstensi pgvector tersedia; jalankan backend/prisma/pgvector-setup.sql untuk mengaktifkan kolom vector(64) & indeks HNSW."
        : "PostgreSQL lokal belum memasang ekstensi pgvector — sistem otomatis menggunakan cosine similarity fallback pada PostgreSQL. Pada Supabase, aktifkan pgvector dan jalankan backend/prisma/pgvector-setup.sql.",
  };
}

/**
 * Simpan dokumen pengetahuan beserta embedding vector-nya (dan sinkronkan ke kolom pgvector bila aktif).
 */
export async function upsertKnowledgeDocument(input: {
  id?: string;
  title: string;
  category: KnowledgeCategory;
  content: string;
  metadata?: Record<string, unknown> | null;
}) {
  const embedding = computeTextEmbedding(`${input.title} ${input.content}`);
  const data = {
    title: input.title.trim(),
    category: input.category,
    content: input.content.trim(),
    metadata: input.metadata
      ? (input.metadata as Prisma.InputJsonValue)
      : Prisma.JsonNull,
    embedding: embedding as unknown as Prisma.InputJsonValue,
    embeddingDim: EMBEDDING_DIM,
  };

  const doc = input.id
    ? await prisma.knowledgeDocument.update({ where: { id: input.id }, data })
    : await prisma.knowledgeDocument.create({ data });

  const cap = await inspectPgvectorCapability();
  if (cap.pgvectorInstalled && cap.nativeVectorColumnReady) {
    const vectorLiteral = `[${embedding.join(",")}]`;
    await prisma
      .$executeRawUnsafe(
        `UPDATE "knowledge_documents" SET "embedding_vec" = $1::vector WHERE "id" = $2`,
        vectorLiteral,
        doc.id,
      )
      .catch(() => {
        // Fallback aman jika dimensi berbeda
      });
  }

  return doc;
}

/**
 * Pencarian berbasis kemiripan (Vector Search):
 * - Memakai operator cosine distance native pgvector (`<=>`) jika aktif di Supabase/PostgreSQL.
 * - Otomatis fallback ke perhitungan cosine similarity di Node.js atas embedding PostgreSQL bila pgvector belum terpasang.
 */
export async function searchKnowledgeByVector(
  queryText: string,
  options?: { limit?: number; category?: KnowledgeCategory; minScore?: number },
): Promise<{
  engine: "pgvector_native" | "postgresql_json_cosine";
  results: KnowledgeSearchResult[];
}> {
  const limit = Math.max(1, Math.min(20, options?.limit ?? 5));
  const minScore = options?.minScore ?? 0.05;
  const queryVec = computeTextEmbedding(queryText);

  const cap = await inspectPgvectorCapability();
  if (cap.pgvectorInstalled && cap.nativeVectorColumnReady) {
    try {
      const vectorLiteral = `[${queryVec.join(",")}]`;
      const rows = options?.category
        ? await prisma.$queryRawUnsafe<
            Array<{
              id: string;
              title: string;
              category: KnowledgeCategory;
              content: string;
              metadata: Record<string, unknown> | null;
              updated_at: Date;
              similarity: number;
            }>
          >(
            `SELECT id, title, category, content, metadata, updated_at,
                    (1 - (embedding_vec <=> $1::vector))::float AS similarity
             FROM knowledge_documents
             WHERE embedding_vec IS NOT NULL AND category = $2::"KnowledgeCategory"
             ORDER BY embedding_vec <=> $1::vector
             LIMIT $3`,
            vectorLiteral,
            options.category,
            limit,
          )
        : await prisma.$queryRawUnsafe<
            Array<{
              id: string;
              title: string;
              category: KnowledgeCategory;
              content: string;
              metadata: Record<string, unknown> | null;
              updated_at: Date;
              similarity: number;
            }>
          >(
            `SELECT id, title, category, content, metadata, updated_at,
                    (1 - (embedding_vec <=> $1::vector))::float AS similarity
             FROM knowledge_documents
             WHERE embedding_vec IS NOT NULL
             ORDER BY embedding_vec <=> $1::vector
             LIMIT $2`,
            vectorLiteral,
            limit,
          );

      return {
        engine: "pgvector_native",
        results: rows
          .filter((r) => r.similarity >= minScore)
          .map((r) => ({
            id: r.id,
            title: r.title,
            category: r.category,
            content: r.content,
            similarity: Number(r.similarity.toFixed(4)),
            metadata: r.metadata,
            updatedAt: r.updated_at.toISOString(),
          })),
      };
    } catch {
      // Lanjut ke fallback cosine similarity jika query native gagal
    }
  }

  const docs = await prisma.knowledgeDocument.findMany({
    where: options?.category ? { category: options.category } : undefined,
    orderBy: { updatedAt: "desc" },
    take: 200,
  });

  const scored: KnowledgeSearchResult[] = docs
    .map((doc) => {
      const storedVec = Array.isArray(doc.embedding)
        ? (doc.embedding as number[])
        : computeTextEmbedding(`${doc.title} ${doc.content}`);
      const sim = cosineSimilarity(queryVec, storedVec);
      return {
        id: doc.id,
        title: doc.title,
        category: doc.category,
        content: doc.content,
        similarity: Number(sim.toFixed(4)),
        metadata:
          doc.metadata && typeof doc.metadata === "object" && !Array.isArray(doc.metadata)
            ? (doc.metadata as Record<string, unknown>)
            : null,
        updatedAt: doc.updatedAt.toISOString(),
      };
    })
    .filter((item) => item.similarity >= minScore)
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, limit);

  return {
    engine: "postgresql_json_cosine",
    results: scored,
  };
}
