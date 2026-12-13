# Kajian Database: PostgreSQL, Supabase & Ekstensi `pgvector` untuk GSP Apparel

Dokumen ini merupakan hasil kajian teknis poin 4 catatan pengembangan:
1. Penggunaan **PostgreSQL** sebagai database relasional utama.
2. Rekomendasi **Supabase** sebagai platform managed PostgreSQL & backend pendukung.
3. Evaluasi pemanfaatan fitur **Vector Search (`pgvector`)** pada PostgreSQL untuk mendukung kebutuhan AI GSP Apparel.

---

## 1. Mengapa PostgreSQL + Supabase Direkomendasikan?

| Aspek | PostgreSQL Lokal | Supabase PostgreSQL (Disarankan) |
|---|---|---|
| **Kompatibilitas Prisma ORM** | 100% native | 100% native (`DATABASE_URL` pooler + `DIRECT_URL` migrasi) |
| **Ekstensi `pgvector`** | Perlu instalasi ekstensi sistem terpisah | **Tersedia bawaan (1 klik / `CREATE EXTENSION vector`)** |
| **Pengelolaan & Monitoring** | Manual via CLI / pgAdmin | **Supabase Studio** (Table Editor, SQL Editor, Logs, Query Performance) |
| **Connection Pooling** | Manual | **Supavisor / PgBouncer** bawaan (aman untuk Render Free Tier) |
| **Ekspansi Masa Depan** | Perlu layanan tambahan | Siap untuk **Supabase Storage** (unggah desain selain Google Drive) & **Realtime** |
| **Biaya Awal (Capstone / UMKM)** | Lokal gratis | **Free Tier: 500 MB database + 1 GB file storage** |

### Konfigurasi Koneksi Supabase dengan Backend Express.js + Prisma
Pada Express.js (`backend/`):
- `DATABASE_URL`: memakai **Transaction Pooler (port `6543`, `?pgbouncer=true`)** untuk query aplikasi sehari-hari.
- `DIRECT_URL`: memakai **Session / Direct Connection (port `5432`)** untuk menjalankan `prisma migrate deploy` (aktifkan baris `directUrl = env("DIRECT_URL")` di `backend/prisma/schema.prisma`).

---

## 2. Hasil Kajian: Pemanfaatan `pgvector` di PostgreSQL

**Kesimpulan Kajian:** **Ya — PostgreSQL dengan ekstensi `pgvector` sangat layak dan efisien** dipakai di GSP Apparel tanpa perlu menambah vector database terpisah (seperti Pinecone/Qdrant), sehingga arsitektur tetap sederhana dan hemat biaya.

### 2.1 Kasus Penggunaan Nyata di GSP Apparel
1. **RAG (Retrieval-Augmented Generation) untuk WhatsApp Business AI Chatbot** *(Sudah Diimplementasikan)*
   - Tabel `knowledge_documents` menyimpan katalog produk, kisaran harga, estimasi durasi, kebijakan pengiriman bertahap, gratis ongkir Jawa, dan garansi revisi 5 hari.
   - Saat customer mengirim pesan ke WhatsApp Business (`/api/v1/whatsapp/webhook` atau `/simulate`), sistem mencari dokumen paling mirip secara semantik lalu menyuntikkannya ke prompt AI Chatbot (`POST /chatbot/reply`).
   - Hasilnya: balasan chatbot akurat dan konsisten dengan kebijakan GSP Apparel tanpa halusinasi harga.
2. **Pencarian Pesanan Serupa Historis (Rekomendasi Estimasi & Repeat Order)**
   - Vektorisasi catatan spesifikasi pesanan (bahan, jenis bordir, jumlah, produk) memungkinkan admin menemukan pesanan serupa sebelumnya untuk acuan harga dan durasi produksi.
3. **Deteksi Keluhan / Pertanyaan Berulang**
   - Mengelompokkan pesan `KELUHAN` atau `TANYA_PRODUK` yang mirip untuk dilaporkan otomatis dalam **Laporan AI** mingguan/bulanan.

### 2.2 Perbandingan Indeks & Dimensi Vektor

| Parameter | Implementasi Saat Ini (Hybrid) | Upgrade Produksi (Gemini Embeddings) |
|---|---|---|
| **Dimensi Vektor** | `64-dim` normalized n-gram hash (`EMBEDDING_DIM = 64`) | `768-dim` (`gemini-embedding-001` / `text-embedding-004`) |
| **Indeks pgvector** | **HNSW** (`vector_cosine_ops`) | **HNSW** (`vector_cosine_ops`) |
| **Alasan HNSW vs IVFFlat** | HNSW tidak butuh fase training awal, recall tinggi pada dataset kecil–menengah (<100k baris), aman untuk tabel yang sering ditambah dokumen. | Sama — HNSW optimal untuk skala UMKM (ratusan hingga puluhan ribu baris). |
| **Kebutuhan Storage (10.000 dokumen)** | ~3 MB (sangat ringan) | ~35–45 MB (masih <10% kuota 500 MB Supabase Free Tier) |

### 2.3 Arsitektur Hybrid Fallback (Lokal vs Supabase)
Agar pengembangan lokal (PostgreSQL standar tanpa ekstensi `pgvector`) dan produksi (Supabase dengan `pgvector`) berjalan mulus tanpa error:
- `backend/src/lib/vector-search.ts` memeriksa keberadaan ekstensi `vector` & kolom `embedding_vec` secara otomatis saat runtime (dan melaporkannya pada `GET /api/v1/health`).
- **Jika `pgvector` aktif (Supabase):** menjalankan query native cosine distance `<=>` dengan indeks HNSW (`backend/prisma/pgvector-setup.sql`).
- **Jika `pgvector` belum terpasang (PostgreSQL lokal):** otomatis memakai perhitungan cosine similarity atas vektor yang tersimpan di kolom JSONB `knowledge_documents.embedding`.

---

## 3. Langkah Mengaktifkan `pgvector` di Supabase

1. Jalankan migrasi Prisma terlebih dahulu:
   ```bash
   cd backend
   pnpm db:migrate:deploy
   pnpm db:seed
   ```
2. Buka **Supabase Dashboard -> SQL Editor**, lalu jalankan isi file [`backend/prisma/pgvector-setup.sql`](../backend/prisma/pgvector-setup.sql).
3. Verifikasi melalui endpoint `GET /api/v1/health`: pastikan `dependencies.vectorSearch.engine` bernilai `"pgvector_native"` dan `pgvectorInstalled: true`.
