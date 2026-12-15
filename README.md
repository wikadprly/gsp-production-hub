# GSP Apparel Production Hub (GSP-Production-Hub)

Sistem informasi manajemen produksi, pelanggan, dan laporan berbasis web (*web app*) untuk **GSP Apparel (Semarang)**. Dirancang dengan arsitektur **Decoupled Full-Stack** untuk mendigitalkan pencatatan pesanan multi-channel, mengurai teks pesanan tidak terstruktur dengan **Gemini**, serta memprediksi risiko keterlambatan produksi dan memberikan rekomendasi antrean prioritas lewat *AI Risk Scoring* berbasis data historis (tanpa integrasi WhatsApp/vector search).

## Konteks Capstone (Asah 2026)

- **Team:** A26-CS117
- **Nama Produk:** GSP-Production-Hub
- **Partner Industri:** GSP Apparel (UMKM Konveksi, Semarang)
- **Referensi Dokumen:** `docs/Project Brief - Capstone Asah 2026.pdf`, `docs/[Asah 2026] Project Plan - A26-CS117.pdf`, `docs/catatan-hasil-diskusi.md`, `docs/analisis-sistem.md`
- **Spesifikasi Sheet:** `docs/gsp-spesifikasi-sheet.xlsx` (matriks kolom status per pesanan/produk)

## Gambaran Arsitektur

```mermaid
flowchart TD
    A["Landing Page Publik (Vite/React)"] -->|CTA Login Admin| B["Frontend Admin (Vite/React + Axios)"]
    B -->|REST API + Cookie Session| C["Backend API (Express.js)"]
    C -->|Prisma ORM| D[("PostgreSQL / Supabase")]
    C -->|HTTP JSON| E["AI Service (FastAPI)"]
    E -.->|Prompting| F["Gemini (AI Order Parsing & Laporan)"]
    E -.->|Inference| G["Model Risiko (scikit-learn)"]
```

### Stack Utama
| Komponen | Teknologi | Fungsi Utama |
|---|---|---|
| **Frontend Web** | Vite 7, React 19, TypeScript, Tailwind CSS v4, Radix UI, Axios | Landing page publik, login admin (`/admin/login`), dashboard admin, antrean produksi, formulir pesanan, *AI Order Draft*, laporan |
| **Backend API** | Node.js, Express.js 4, TypeScript, Joi, Prisma, Cookie Auth | REST API `/api/v1/*`, validasi ketat, business logic, *state machine* status, proteksi `AUTH_SECRET` |
| **AI Service** | Python 3.10+, FastAPI, Pydantic, google-genai, scikit-learn | Parsing pesanan teks, ekstraksi nama/rincian, laporan otomatis, prediksi risiko keterlambatan |
| **Database** | PostgreSQL (Supabase/Neon/lokal) | Penyimpanan relasional pesanan, pelanggan, status history, AI parse log, riwayat risiko |

> **Catatan:** Proyek ini menggunakan **Vite (React) + Axios + Express.js**, **bukan Next.js**. Integrasi WhatsApp dan vector search (pgvector) tidak termasuk pada scope branch ini.

## Fitur Inti

- **Pemisahan akses publik/admin:** Landing page di `/`, panel admin di `/admin/*` dengan guard login (`/admin/login?next=...`).
- **CRUD Pesanan End-to-End:** Tambah, lihat, edit, hapus pesanan; status `Pengajuan -> Diterima -> Produksi -> Selesai -> Dikirim Sebagian -> Dikirim`.
- **Manajemen Pelanggan:** Profil pelanggan, histori order, repeat-order tracking.
- **AI Order Parsing (Gemini):** Tempel teks pesanan acak -> draf JSON terstruktur (pelanggan, item, deadline, harga) dengan fallback aman.
- **Ekstraksi Rincian Nama AI:** Urai daftar nama/ukuran dari teks bebas ke tabel rincian.
- **AI Risk Scoring:** Skor risiko + label + alasan + rekomendasi untuk prioritas produksi.
- **Antrean & Timeline Produksi:** Urutan prioritas, beban aktif, kapasitas bordir, pengiriman tertunda.
- **Laporan Produksi/Operasional:** Generate laporan naratif via AI service (fallback deterministik).
- **Audit Log AI:** Riwayat parsing AI (simpan/tinjau/tolak/hapus draf).

## Struktur Monorepo

```text
gsp-production-hub/
+- frontend/          # Vite React web app (landing + admin)
+- backend/           # Express REST API + Prisma
+- ai-service/        # FastAPI (Gemini + risk model)
+- docs/              # Dokumen capstone, API contract, deployment
+- .env.example
+- README.md
```

## Menjalankan Secara Lokal

### Prasyarat
- Node.js >= 18 dan `pnpm`
- Python >= 3.10
- PostgreSQL (lokal atau Supabase/Neon)

### 1) Database & Backend
```bash
cd backend
pnpm install
copy .env.example .env   # lalu isi DATABASE_URL dan AUTH_SECRET
pnpm db:generate
pnpm db:migrate
pnpm db:seed
pnpm dev                 # http://localhost:4000 (health: /api/v1/health)
```

### 2) AI Service (FastAPI)
```bash
cd ai-service
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env   # isi GEMINI_API_KEY bila ingin parsing LLM
uvicorn app.main:app --reload --port 8000
```

### 3) Frontend (Vite)
```bash
cd frontend
pnpm install
copy .env.example .env   # VITE_API_BASE_URL=http://localhost:4000/api/v1
pnpm dev                 # http://localhost:5173
```

### Akun Demo (seed)
- Email: `admin@gspapparel.id`
- Password default dev: `admin123` (hanya bila `SEED_ADMIN_PASSWORD` tidak diset dan bukan production)
- Untuk non-dev/production, set `SEED_ADMIN_PASSWORD` sebelum `pnpm db:seed` (wajib saat `NODE_ENV=production`)

## Verifikasi Cepat
```bash
cd frontend && npx tsc --noEmit
cd backend && npx tsc --noEmit
cd ai-service && python -m compileall -q app
```

## Catatan Keamanan/Operasional
- `AUTH_SECRET` wajib diganti dan akan ditolak saat `NODE_ENV=production` jika kosong/default.
- Cookie session bersifat `httpOnly`; CORS harus mengizinkan origin frontend produksi.
- Jangan commit `.env`/secret. Untuk deployment lihat `docs/deployment.md`.
