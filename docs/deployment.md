# Panduan Deployment Free Tier (Neon + Render + Netlify / Cloudflare Pages)

Aplikasi GSP Apparel Production Hub dirancang **decoupled** sehingga setiap komponen dapat di-deploy secara terpisah menggunakan layanan **free tier**:

| Komponen | Layanan Free Tier | Folder Sumber |
|---|---|---|
| **Database (PostgreSQL)** | [Neon](https://neon.tech) | `backend/prisma/schema.prisma` |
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

## Langkah 2 — Deploy Express Backend ke Render (Free Tier)

Repo sudah dilengkapi Blueprint [`render.yaml`](../render.yaml):

1. Login ke **Render** -> klik **New +** -> **Web Service** (atau **Blueprint** menggunakan `render.yaml`).
2. Hubungkan repositori GitHub `gsp-production-hub`.
3. Konfigurasi layanan (jika manual):
   - **Root Directory:** `backend`
   - **Build Command:** `pnpm install && pnpm db:generate && pnpm build`
   - **Start Command:** `pnpm start`
   - **Health Check Path:** `/api/v1/health`
4. Tambahkan Environment Variables di Render:
   - `NODE_ENV=production`
   - `DATABASE_URL=<Neon PostgreSQL connection string>`
   - `AUTH_SECRET=<string acak minimal 32 karakter>`
   - `CORS_ORIGIN=https://<nama-site-anda>.netlify.app`
   - `AI_SERVICE_URL=https://<ai-service-render>.onrender.com`
   - `AI_SERVICE_TIMEOUT_MS=25000`
   - *(Opsional)* `RISK_STRICT_MODE=false` — model risiko juga dilayani ai-service di atas (`/risk-score`), tidak perlu URL terpisah
5. Setelah deploy selesai, verifikasi dengan membuka `https://<backend-render>.onrender.com/api/v1/health`.

---

## Langkah 3 — Deploy Vite Frontend ke Netlify atau Cloudflare Pages (Free Tier)

### Opsi A: Netlify (otomatis membaca `frontend/netlify.toml`)
1. Login ke **Netlify** -> **Add new site** -> **Import an existing project** -> pilih repo GitHub.
2. Pengaturan build:
   - **Base directory:** `frontend`
   - **Build command:** `pnpm install && pnpm build`
   - **Publish directory:** `dist`
3. Tambahkan Environment Variable:
   - `VITE_API_BASE_URL=https://<backend-render>.onrender.com/api/v1`
4. Klik **Deploy site**. File `frontend/netlify.toml` dan `frontend/public/_redirects` otomatis menangani routing SPA React Router (`/* -> /index.html`).

### Opsi B: Cloudflare Pages
1. Login ke **Cloudflare Dashboard** -> **Workers & Pages** -> **Create application** -> **Pages** -> **Connect to Git**.
2. Pengaturan build:
   - **Root directory:** `frontend`
   - **Build command:** `pnpm install && pnpm build`
   - **Build output directory:** `dist`
3. Tambahkan Environment Variable:
   - `VITE_API_BASE_URL=https://<backend-render>.onrender.com/api/v1`
4. File `frontend/public/_redirects` otomatis digunakan Cloudflare Pages untuk SPA routing.

---

## Langkah 4 — Verifikasi Akhir di Browser Desktop & Ponsel

1. Pastikan `CORS_ORIGIN` di Render sudah memuat domain produksi Netlify/Cloudflare Pages Anda (tanpa trailing slash).
2. Buka URL publik aplikasi di browser laptop dan ponsel.
3. Login dengan akun demo (`admin@gspapparel.id` / `admin123`), uji:
   - Dashboard & panel Analisis Risiko Data Science
   - Tambah pesanan manual & ubah status produksi
   - Rapikan pesan dengan AI & verifikasi catatan baru muncul di **Riwayat Layanan Gen AI**
   - Antrean & Timeline Produksi
