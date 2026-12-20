# GSP Apparel Production Hub

Sistem informasi manajemen produksi, pelanggan, dan laporan berbasis web untuk **GSP Apparel (Semarang)**. Aplikasi ini dibangun dengan arsitektur **decoupled full-stack** untuk mendigitalkan pencatatan pesanan, mengurai teks pesanan tidak terstruktur dengan bantuan AI, memprioritaskan produksi lewat *risk scoring*, dan menghasilkan laporan operasional.

> Hasil capstone adalah **prototype/MVP** untuk demonstrasi dan validasi, bukan klaim dampak bisnis yang sudah tercapai.

---

## 1. Tentang Program

- **Program:** Asah 2026 (led by Dicoding, supported by GoTo)
- **Tahap:** Capstone Project
- **ID Tim:** A26-CS117
- **Nama Produk:** GSP-Production-Hub
- **Judul Use Case:** Sistem Informasi Manajemen Produksi dan Pelanggan (CRM & Production Management) GSP Apparel
- **Partner/UMKM:** GSP Apparel (UMKM konveksi, Gayamsari, Semarang)
- **Status Use Case:** Sudah dikonfirmasi oleh UMKM

**Dokumen pendukung (`docs/`):** Project Brief, Project Plan A26-CS117, catatan hasil diskusi, analisis sistem, spesifikasi sheet, mockup & desain, kontrak API, panduan deployment.

---

## 2. Ringkasan Proyek

GSP Apparel menerima pesanan dari WhatsApp, Instagram, dan toko offline, lalu pencatatan dilakukan manual (spreadsheet). Kondisi ini menyulitkan pemantauan status/timeline dan penentuan prioritas saat pesanan menumpuk.

Proyek ini membangun web admin terpusat untuk:
- mencatat pesanan/pelanggan secara terstruktur,
- mengubah teks pesanan mentah menjadi draf terstruktur (AI parsing),
- menghitung risiko keterlambatan untuk rekomendasi prioritas produksi,
- memantau antrean/status produksi,
- menghasilkan laporan operasional otomatis berbasis metrik periode.

Seluruh pengembangan dan pengujian menggunakan **data sintetis/contoh**.

---

## 3. Studi Kasus & Masalah UMKM

| Item | Keterangan |
|---|---|
| Nama UMKM | GSP Apparel |
| Bidang usaha | Konveksi |
| Lokasi | Gayamsari, Semarang |
| PIC UMKM | Rakha Indra Kumara (Staff) |
| Tanggal wawancara | 24 Oktober 2026 |
| Kanal penjualan | WhatsApp, Instagram, toko offline |
| Target pelanggan | Organisasi mahasiswa, perusahaan/instansi, sekolah |

**Produk utama:** kemeja PDH, jaket angkatan, vest, kaos, lanyard, ID card, plakat, pin.

**Masalah utama:**
- Pencatatan manual berisiko tidak rapi/hilang.
- Status dan timeline pesanan sulit dilacak saat volume tinggi.
- Prioritas produksi sulit ditentukan; kapasitas bordir terbatas (±12 pcs per proses).
- Keterlambatan berpotensi menimbulkan komplain pelanggan.

---

## 4. Solusi & Alur MVP

**Alur utama:**
1. Admin login ke panel admin.
2. Admin input pesanan manual atau tempel teks/CSV untuk diparse AI.
3. AI mengubah teks menjadi draf pesanan terstruktur (admin tetap meninjau/mengoreksi).
4. Data pesanan disimpan ke database PostgreSQL.
5. Backend memanggil AI service untuk *risk scoring* (skor/level/alasan/rekomendasi).
6. Dashboard/antrean menampilkan prioritas dan status produksi.
7. Admin memperbarui status/pengiriman; sistem menyimpan riwayat.
8. Admin menghasilkan laporan operasional otomatis berdasarkan metrik periode.

**Di luar scope:**
- Website portofolio/katalog publik penuh (selain landing sederhana proyek ini).
- Pembayaran online/akuntansi.
- Integrasi WhatsApp Business API/chatbot dan vector search.
- Akses pelanggan untuk cek status mandiri.
- Aplikasi mobile native dan migrasi total data lama.

---

## 5. Sumber Daya Proyek (Tech Stack)

Aplikasi dibangun **decoupled** (bukan Next.js): frontend Vite terpisah dari backend Express, AI service FastAPI dipanggil lewat backend.

```text
Landing/Admin (Vite + React) --HTTP/JSON + Cookie Session--> Backend (Express /api/v1/*) --Prisma--> PostgreSQL
                                                              \
                                                               -> AI Service (FastAPI) -> Gemini (parsing/laporan)
                                                                                      -> Model risiko (scikit-learn)
```

| Kategori | Teknologi | Fungsi |
|---|---|---|
| Frontend | Vite 7, React 19, TypeScript, React Router, Tailwind CSS v4, Radix UI, Axios | Landing publik (`/`), login admin, dashboard, CRUD pesanan/pelanggan, AI parsing, antrean, laporan |
| Backend | Node.js, Express 4, TypeScript, Joi, Prisma ORM, Axios | REST API `/api/v1/*`, auth session, validasi, business logic, state machine status, pintu tunggal ke DB & AI service |
| AI Service | Python 3.10+, FastAPI, Pydantic, google-genai, scikit-learn, joblib | Parsing teks pesanan, klasifikasi intent, risk scoring, generate laporan |
| Database | PostgreSQL (lokal / Supabase) | Penyimpanan users, customers, products, orders, order items/shipments/status histories, AI logs/reports, risk assessments |
| Deployment (target free tier) | Netlify/Cloudflare Pages (FE), Render (BE/AI), Supabase/Neon (DB) | Konfigurasi contoh: `render.yaml`, `frontend/netlify.toml`, `docs/deployment.md` |

**Catatan arsitektur penting:**
- Frontend **tidak** memanggil AI service langsung.
- Auth admin memakai cookie `httpOnly` (`withCredentials`), bukan token `localStorage`.
- AI parsing/laporan memakai Gemini saat `GEMINI_API_KEY` terkonfigurasi; bila tidak tersedia, sistem memakai fallback rule-based/template (mode tercatat di `serviceMode/modelName`).

---

## 6. Fitur Utama

- **Pemisahan akses publik/admin:** landing `/`, login `/admin/login`, panel admin terlindungi `/admin/*` (redirect `?next=...`).
- **Manajemen pesanan (CRUD):** tambah/lihat/edit/hapus, detail item/rincian, catatan, tenggat, harga/DP.
- **State machine status:** `PENGAJUAN -> DITERIMA -> PRODUKSI -> SELESAI/DIKIRIM_SEBAGIAN -> DIKIRIM` (termasuk pengiriman bertahap).
- **Manajemen pelanggan:** daftar/detail pelanggan, histori pesanan, repeat-order.
- **AI Order Parsing:** teks/CSV -> draf JSON terstruktur (pelanggan, item, jumlah, deadline, harga, status bayar, intent 4 kelas) + riwayat AI log.
- **Risk Scoring:** skor 0-100, level risiko, alasan, dan rekomendasi prioritas.
- **Dashboard & Antrean:** ringkasan operasional, prioritas produksi, monitoring beban/pengiriman.
- **Laporan Otomatis AI:** laporan operasional dari metrik periode (opsional fokus analisis), tersimpan ke riwayat.
- **Dokumentasi API:** OpenAPI/Swagger di `/api/v1/docs`.

---

## 7. Struktur Repositori

```text
gsp-production-hub/
├─ frontend/                  # Vite + React web app (landing + admin)
│  ├─ src/
│  │  ├─ components/          # UI, layout, forms, pages
│  │  ├─ lib/                 # api-client (Axios), api, types, helpers
│  │  ├─ App.tsx              # routing
│  │  └─ main.tsx
│  └─ netlify.toml
├─ backend/                   # Express REST API + Prisma
│  ├─ prisma/                 # schema.prisma, migrations, seed.ts
│  └─ src/
│     ├─ config/              # env
│     ├─ routes/              # endpoint /api/v1/*
│     ├─ services/            # business logic / orchestration
│     ├─ validators/          # Joi schemas
│     ├─ middlewares/         # auth, validate, error
│     └─ lib/                 # prisma, auth, ai-service, risk, openapi
├─ ai-service/                # FastAPI (Gemini + risk model)
│  ├─ app/                    # routers, services, schemas, prompts, utils
│  ├─ models/                 # artefak model (.joblib)
│  ├─ tests/
│  └─ requirements.txt
├─ docs/                      # dokumen capstone, API contract, deployment
├─ scripts/                   # utilitas dev
├─ .env.example
├─ package.json               # skrip root (pnpm + concurrently)
└─ README.md
```
### Model AI untuk Pengumpulan Capstone

File model dapat dilihat dan diunduh melalui [folder Google Drive Model AI](https://drive.google.com/drive/folders/1avahwOU_M_79yicKCBv8gBWmFU_ekdvr?usp=drive_link).

- `intent_model.joblib` untuk klasifikasi maksud pesan.
- `risk_model.joblib` untuk penilaian risiko keterlambatan pesanan.
---

## 8. Routing Frontend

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

> Route legacy (mis. `/orders`, `/customers`) diarahkan ke route `/admin/*` yang sesuai.

---

## 9. Menjalankan Proyek

### Prasyarat
- Node.js >= 18 dan `pnpm`
- Python >= 3.10
- PostgreSQL (lokal atau Supabase)

### 1) Siapkan environment

```powershell
Copy-Item .env.example .env
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env
Copy-Item ai-service\.env.example ai-service\.env
```

Nilai penting:
- `backend/.env`: `DATABASE_URL`, `AUTH_SECRET` (wajib kuat di production), `AI_SERVICE_URL=http://localhost:8000`.
- `frontend/.env`: `VITE_API_BASE_URL=http://localhost:4000/api/v1`.
- `ai-service/.env`: `GEMINI_API_KEY` (key Gemini asli agar parsing/laporan memakai LLM). Jika kosong, AI service memakai fallback rule-based/template.

### 2) Jalankan backend (database + API)

```powershell
cd backend
pnpm install
pnpm db:generate
pnpm db:migrate
pnpm db:seed
pnpm dev
```

Backend: `http://localhost:4000` (health: `http://localhost:4000/api/v1/health`).

### 3) Jalankan AI service

```powershell
cd ai-service
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

AI service: `http://localhost:8000` (health: `/health`, docs: `/docs`).

### 4) Jalankan frontend

```powershell
cd frontend
pnpm install
pnpm dev
```

Frontend: `http://localhost:5173`.

### Alternatif (root, setelah env/dependency siap)

```powershell
pnpm install
pnpm dev
```

`pnpm dev` menjalankan backend, frontend, dan AI service sekaligus. Bisa juga: `pnpm dev:backend`, `pnpm dev:frontend`, `pnpm dev:ai`.

---

## 10. Akun Demo & Verifikasi

**Akun demo (seed):**
- Email: `admin@gspapparel.id`
- Password: `admin123` (default dev, hanya bila `SEED_ADMIN_PASSWORD` tidak diset dan bukan production)

Untuk non-dev/production, set `SEED_ADMIN_PASSWORD` sebelum `pnpm db:seed` (`NODE_ENV=production` mewajibkan ini).

**Verifikasi cepat:**

```powershell
cd frontend; npx tsc --noEmit
cd backend; npx tsc --noEmit
cd ai-service; python -m compileall -q app
```

Jika environment test Python tersedia:

```powershell
cd ai-service; python -m pytest -q
```

---

## 11. Tim & Rencana Penugasan

| Nama | ID Peserta | Learning Path | Fokus Utama |
|---|---|---|---|
| **Atha Renata** | fs338b6x0276 | AI Full-Stack Developer | Pengujian & integrasi FE-BE, dukungan backend, skenario uji/demo |
| **Alisha Fatima Putri Kurniawan** | fs200b6x0149 | AI Full-Stack Developer | Frontend, wireframe/UI admin, integrasi antarmuka ke API |
| **Wika Dwi Aprilia** | fs338b6x1778 | AI Full-Stack Developer | Komunikasi UMKM, backend/DB, auth, CRUD/status, integrasi layanan |
| **Febri Nur Ardian Syah** | ds631b6y0607 | Data Science Specialist | Data sintetis, EDA/feature engineering, model risiko, evaluasi |
| **Kaila Talitha Putri** | ae200b6x0859 | AI Engineer | Prompt/schema parsing, evaluasi model Gen AI, kualitas ekstraksi |
| **Ilham Dwipangga Sunarko Putra** | ae338b6y0782 | AI Engineer | Layanan FastAPI AI, endpoint parsing/risk/laporan, deployment integrasi |

**Tanggung jawab lintas peran:** Komunikasi UMKM (Wika), Integrasi pekerjaan (Kaila), Pengujian (Atha), Hasil akhir (Febri).

---

## 12. Jadwal Pengerjaan

Jadwal mengikuti rencana capstone tim (A26-CS117) dan dapat disesuaikan dengan progres validasi UMKM.

| Tahap | Periode |
|---|---|
| W1 | 20–26 Nov 2026 |
| W2 | 27 Nov–3 Des 2026 |
| W3 | 4–10 Des 2026 |
| W4 | 11–20 Des 2026 |
| W5 | 24–31 Des 2026 |

**Ringkasan milestone:**
- **W1:** setup repo/workflow, konfirmasi kebutuhan UMKM, desain UI & skema data awal, rancangan prompt/AI.
- **W2:** implementasi backend/FE inti, CRUD pesanan, dataset sintetis, baseline model AI/risk.
- **W3:** integrasi FE-BE-AI, alur parsing -> review -> simpan, dashboard/antrean/risk, finalisasi MVP.
- **W4:** pengujian end-to-end, bug fixing, dokumentasi teknis & demo.
- **W5:** demo ke UMKM, feedback, dan finalisasi.

---

## 13. Manajemen Risiko & Mitigasi

| Risiko/Isu | Dampak | Mitigasi |
|---|---|---|
| Beban kerja tidak seimbang / anggota berhalangan | Task tertunda | Pembagian tugas jelas, cek progres mingguan, redistribusi task |
| Kuota/API AI tidak tersedia | Parsing/laporan LLM terganggu | Monitoring pemakaian, fallback rule-based/template, mode input manual |
| Hasil AI tidak akurat | Data pesanan salah masuk | Review/edit admin sebelum simpan, evaluasi prompt/model |
| Data uji kurang bervariasi | Bug tidak terdeteksi | Data sintetis bervariasi + skenario uji end-to-end |
| Integrasi FE-BE-AI bermasalah | Alur utama gagal | Kontrak API jelas, integrasi bertahap, logging/error handling |
| PIC UMKM tidak tersedia | Validasi/demo tertunda | Jadwal konfirmasi lebih awal, opsi demo async + follow-up |
| Deployment/akses bermasalah | Demo terganggu | Deploy lebih awal, cek health endpoint, siapkan demo lokal |

---

## 14. Data, Privasi, Status & Atribusi

**Data & privasi:**
- Pengembangan/pengujian memakai **data contoh/sintetis**.
- Jangan memasukkan data pribadi pelanggan asli, kredensial, atau secret (`.env`, API key) ke repositori.
- `AUTH_SECRET` wajib kuat di production (divalidasi backend).
- Hasil AI bersifat bantuan keputusan; admin tetap meninjau sebelum menyimpan/menindaklanjuti.

**Status saat ini:**
- Arsitektur decoupled frontend-backend-ai-service berjalan.
- Fitur aktif: auth admin, CRUD pesanan/pelanggan, AI parsing, risk scoring, antrean/dashboard, laporan operasional AI.

**Atribusi:**
Proyek ini merupakan bagian dari **Capstone Project Asah 2026** (Dipimpin oleh Dicoding, didukung oleh GoTo).  
Tim **A26-CS117** — GSP Apparel Production Hub.
