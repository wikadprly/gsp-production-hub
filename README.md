# GSP Apparel Production Hub

Sistem informasi manajemen produksi, pelanggan, dan laporan berbasis web untuk **GSP Apparel (Semarang)**. Aplikasi ini dibangun dengan arsitektur **decoupled full-stack** untuk mendigitalkan pencatatan pesanan, mengurai teks pesanan tidak terstruktur dengan bantuan AI, memprioritaskan produksi lewat *risk scoring*, dan menghasilkan laporan operasional.

> Konteks: Capstone **Asah 2026** (Tim A26-CS117, use case GSP Apparel). Pengembangan/pengujian menggunakan **data sintetis/contoh**, bukan data pelanggan asli.

## Ruang Lingkup

Fitur yang aktif pada proyek ini:
- Landing page publik (`/`) dan panel admin (`/admin/*`) dengan login admin.
- Manajemen pesanan (CRUD), pelanggan, detail item/rincian, dan riwayat status.
- AI parsing teks pesanan menjadi draf terstruktur (Gemini + fallback rule-based).
- *Risk scoring* keterlambatan pesanan (model scikit-learn via AI service) untuk antrean/prioritas.
- Dashboard, antrean produksi, dan laporan operasional otomatis berbasis metrik periode.

Di luar scope proyek ini: integrasi WhatsApp Business/chatbot dan vector search/pgvector.

## Arsitektur & Stack

| Komponen | Teknologi | Catatan |
|---|---|---|
| Frontend | Vite 7, React 19, TypeScript, React Router, Tailwind CSS v4, Radix UI, Axios | `frontend/` (bukan Next.js). Akses API via `frontend/src/lib/api-client.ts`. |
| Backend | Node.js, Express.js, TypeScript, Joi, Prisma ORM | `backend/`, REST API `/api/v1/*`, validasi Joi, OpenAPI di `/api/v1/docs`. |
| AI Service | Python 3.10+, FastAPI, Pydantic, google-genai, scikit-learn | `ai-service/` untuk parsing, risk score, dan generate laporan. |
| Database | PostgreSQL (lokal / Supabase) | Dikelola lewat Prisma (`backend/prisma/schema.prisma`). |

Alur utama:
```text
Landing/Admin (Vite) -> Backend Express (/api/v1/*) -> PostgreSQL
                                  \-> AI Service (FastAPI) -> Gemini / model risiko
```

Catatan arsitektur:
- Frontend **tidak** memanggil AI service langsung; backend adalah pintu tunggal ke DB dan AI service.
- Auth admin memakai sesi cookie `httpOnly` (`withCredentials`), bukan token di `localStorage`.

## Fitur Utama

- **Auth admin**: login/logout, guard route admin, redirect `?next=...`.
- **Pesanan**: tambah/lihat/edit/hapus, status `PENGAJUAN -> DITERIMA -> PRODUKSI -> SELESAI/DIKIRIM_SEBAGIAN -> DIKIRIM`, pengiriman bertahap, dan rincian item.
- **Pelanggan**: daftar/detail pelanggan, histori pesanan, repeat-order.
- **AI Order Parsing**: tempel teks/CSV -> draf JSON terstruktur (pelanggan, item, deadline, harga, status bayar, intent) dengan riwayat log AI.
- **Risk Scoring**: skor/level risiko + alasan & rekomendasi prioritas; ditampilkan di dashboard, antrean, dan detail pesanan.
- **Laporan Otomatis AI**: generate laporan operasional dari metrik periode (Gemini saat terkonfigurasi; fallback template deterministik saat LLM/AI service tidak tersedia).
- **Dashboard & Antrean**: ringkasan operasional, prioritas produksi, dan monitoring pengiriman.

## Struktur Repositori

```text
gsp-production-hub/
├─ frontend/          # Vite + React admin/public web app
│  └─ src/
│     ├─ components/  # UI, layout, pages
│     └─ lib/         # api-client (Axios), types, helpers
├─ backend/           # Express REST API + Prisma
│  ├─ prisma/         # schema, migrations, seed
│  └─ src/
│     ├─ routes/      # endpoint /api/v1/*
│     ├─ services/    # business logic/orchestration
│     ├─ validators/  # Joi schemas
│     └─ lib/         # ai-service client, auth, prisma, dll.
├─ ai-service/        # FastAPI (Gemini + risk model)
│  └─ app/            # routers, services, schemas, prompts
├─ docs/              # dokumen pendukung
├─ .env.example
└─ package.json       # skrip root (pnpm)
```

## Routing Frontend

| Path | Keterangan |
|---|---|
| `/` | Landing page publik |
| `/admin/login` | Login admin |
| `/admin/dashboard` | Dashboard operasional |
| `/admin/orders` | Daftar pesanan |
| `/admin/orders/new` | Tambah pesanan |
| `/admin/orders/:id` | Detail/edit pesanan |
| `/admin/customers` | Daftar pelanggan |
| `/admin/customers/:id` | Detail pelanggan |
| `/admin/ai` | AI parsing & laporan otomatis |
| `/admin/queue` | Antrean/timeline produksi |

> Route legacy (mis. `/orders`) diarahkan ke route `/admin/*` yang sesuai.

## Menjalankan Lokal

### Prasyarat
- Node.js >= 18 dan `pnpm`
- Python >= 3.10
- PostgreSQL (lokal atau Supabase)

### 1. Siapkan environment

Salin contoh env lalu sesuaikan nilainya:

```powershell
Copy-Item .env.example .env
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env
Copy-Item ai-service\.env.example ai-service\.env
```

Minimal yang perlu diisi:
- `backend/.env`: `DATABASE_URL`, `AUTH_SECRET` (kuat untuk production), `AI_SERVICE_URL` (default `http://localhost:8000`).
- `frontend/.env`: `VITE_API_BASE_URL=http://localhost:4000/api/v1`.
- `ai-service/.env`: `GEMINI_API_KEY` (isi key Gemini asli bila ingin parsing/laporan memakai LLM; tanpa key, layanan AI memakai fallback rule-based/template).

### 2. Jalankan database + backend

```powershell
cd backend
pnpm install
pnpm db:generate
pnpm db:migrate
pnpm db:seed
pnpm dev
```

Backend: `http://localhost:4000` (health: `/api/v1/health`).

### 3. Jalankan AI service

```powershell
cd ai-service
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

AI service: `http://localhost:8000` (health/docs: `/health`, `/docs`).

### 4. Jalankan frontend

```powershell
cd frontend
pnpm install
pnpm dev
```

Frontend: `http://localhost:5173`.

### Alternatif (root)

Dari root repo (setelah dependency/env siap):

```powershell
pnpm install
pnpm dev
```

Perintah ini menjalankan backend, frontend, dan AI service sekaligus (`concurrently`).

## Akun Demo (Seed)

- Email: `admin@gspapparel.id`
- Password: `admin123` (default dev, hanya bila `SEED_ADMIN_PASSWORD` tidak diset dan bukan production)

Untuk non-dev/production, set `SEED_ADMIN_PASSWORD` sebelum `pnpm db:seed` (`NODE_ENV=production` mewajibkan ini).

## Verifikasi

```powershell
cd frontend; npx tsc --noEmit
cd backend; npx tsc --noEmit
cd ai-service; python -m compileall -q app
```

Jika environment test Python tersedia:

```powershell
cd ai-service; python -m pytest -q
```

## Catatan

- Jangan commit `.env`/secret. `AUTH_SECRET` wajib kuat di production (divalidasi backend).
- Laporan/parse AI menyimpan `serviceMode`/model untuk membedakan hasil LLM vs fallback.
- Gunakan data contoh/sintetis; jangan memasukkan data pribadi pelanggan nyata ke repo.
