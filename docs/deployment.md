# Panduan Deployment Free Tier (Neon + Render + Netlify / Cloudflare Pages)

Aplikasi GSP Apparel Production Hub dirancang **decoupled** sehingga keempat komponennya dapat di-deploy secara terpisah menggunakan layanan **free tier**:

| Komponen | Layanan Free Tier | Folder Sumber |
|---|---|---|
| **Database (PostgreSQL)** | [Neon](https://neon.tech) | `backend/prisma/schema.prisma` |
| **Layanan AI & Risiko (FastAPI)** | [Render Web Service](https://render.com) | `ai-service/` (lihat `render.yaml`) |
| **Backend API (Express)** | [Render Web Service](https://render.com) | `backend/` (lihat `render.yaml`) |
| **Frontend Web (Vite React)** | [Netlify](https://netlify.com) atau [Cloudflare Pages](https://pages.cloudflare.com) | `frontend/` (lihat `frontend/netlify.toml`) |

---

## Langkah 1 — Siapkan Database PostgreSQL di Neon (Free Tier)

1. Buat project baru di **Neon** (region Singapore `ap-southeast-1` disarankan).
2. Salin connection string PostgreSQL (mis. `postgresql://user:pass@ep-xxxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require`).
3. Jalankan migrasi & seed awal dari lokal dengan mengarahkan `DATABASE_URL` ke Neon:
   ```bash
   cd backend
   # Set DATABASE_URL ke Neon terlebih dahulu
   pnpm db:migrate:deploy
   pnpm db:seed
   ```

---

## Langkah 2 — Deploy Layanan AI (`ai-service`) & Express Backend (`backend`) ke Render

Repo sudah dilengkapi Blueprint [`render.yaml`](../render.yaml) yang mendefinisikan **dua layanan sekaligus**: `gsp-production-hub-ai` (FastAPI) dan `gsp-production-hub-api` (Express).

1. Login ke **Render** -> klik **New +** -> **Blueprint** (hubungkan repo GitHub `gsp-production-hub`), atau buat dua **Web Service** secara manual.
2. **Konfigurasi `gsp-production-hub-ai` (`ai-service/`):**
   - **Root Directory:** `ai-service`
   - **Build Command:** `pip install -r requirements.txt`
   - **Start Command:** `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
   - **Health Check Path:** `/health`
   - **Environment Variables:**
     - `PYTHON_VERSION=3.12.7`
     - `GEMINI_API_KEY=<API key Google Gemini>`
     - `GEMINI_MODEL=gemini-3.5-flash-lite`
     - `PARSER_PROMPT_VERSION=v3`
     - `ALLOWED_ORIGINS=https://<backend-render>.onrender.com`
   - Verifikasi setelah live: buka `https://<ai-service-render>.onrender.com/health` dan pastikan `llm_configured`, `intent_model_loaded`, dan `risk_model_loaded` bernilai `true`.
3. **Konfigurasi `gsp-production-hub-api` (`backend/`):**
   - **Root Directory:** `backend`
   - **Build Command:** `corepack enable && pnpm install --prod=false --frozen-lockfile=false && pnpm db:generate && pnpm build`
   - **Start Command:** `pnpm start`
   - **Health Check Path:** `/api/v1/health`
   - **Environment Variables:**
     - `NODE_ENV=production`
     - `DATABASE_URL=<Neon PostgreSQL connection string>`
     - `AUTH_SECRET=<string acak minimal 32 karakter>` *(otomatis digenerate bila memakai Blueprint)*
     - `CORS_ORIGIN=https://<nama-site-anda>.netlify.app` *(tanpa trailing slash)*
     - `AI_SERVICE_URL=https://<ai-service-render>.onrender.com`
     - `AI_SERVICE_TIMEOUT_MS=35000`
     - `RISK_SERVICE_TIMEOUT_MS=10000`
     - `RISK_STRICT_MODE=false`
   - Verifikasi setelah live: buka `https://<backend-render>.onrender.com/api/v1/health` dan pastikan `database: "connected"`, `genAiService.status: "connected"`, dan `riskModel: "ai_service_model"`.

---

## Langkah 3 — Deploy Vite Frontend ke Netlify atau Cloudflare Pages (Free Tier)

### Opsi A: Netlify (otomatis membaca `frontend/netlify.toml`)
1. Login ke **Netlify** -> **Add new site** -> **Import an existing project** -> pilih repo GitHub.
2. Pengaturan build:
   - **Base directory:** `frontend`
   - **Build command:** `corepack enable && pnpm install --prod=false --frozen-lockfile=false && pnpm build`
   - **Publish directory:** `dist`
3. Tambahkan Environment Variable:
   - `VITE_API_BASE_URL=https://<backend-render>.onrender.com/api/v1`
4. Klik **Deploy site**. File `frontend/netlify.toml` dan `frontend/public/_redirects` otomatis menangani routing SPA React Router (`/* -> /index.html`).

### Opsi B: Cloudflare Pages
1. Login ke **Cloudflare Dashboard** -> **Workers & Pages** -> **Create application** -> **Pages** -> **Connect to Git**.
2. Pengaturan build:
   - **Root directory:** `frontend`
   - **Build command:** `pnpm install --prod=false && pnpm build`
   - **Build output directory:** `dist`
3. Tambahkan Environment Variable:
   - `VITE_API_BASE_URL=https://<backend-render>.onrender.com/api/v1`
4. File `frontend/public/_redirects` otomatis digunakan Cloudflare Pages untuk SPA routing.

---

## Langkah 4 — Verifikasi Akhir di Browser Desktop & Ponsel

1. Pastikan `CORS_ORIGIN` di Render (`gsp-production-hub-api`) sudah memuat domain produksi Netlify/Cloudflare Pages Anda (tanpa trailing slash).
2. Buka URL publik aplikasi di browser laptop dan ponsel.
3. Login dengan akun admin (`admin@gspapparel.id` / `admin123`), lalu uji:
   - Dashboard & panel **Analisis Risiko & Rekomendasi**
   - Tambah pesanan manual, rincian per orang, ekspor CSV, & ubah status produksi
   - **Rapikan Pesanan dengan AI**, lanjutkan draf, tandai sudah ditangani, lihat pesan lengkap, & hapus riwayat
   - **Antrean & Timeline Produksi** serta tombol **Hitung Ulang Skor Risiko** di halaman detail pesanan
