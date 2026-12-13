# GSP Apparel — Sistem Informasi Manajemen Produksi dan Pelanggan (CRM & Production Management)

> **Asah 2026 led by Dicoding, supported by GoTo**
> Capstone Project — Tim **A26-CS117**

Web admin untuk memusatkan data pesanan konveksi GSP Apparel, memantau status dan
timeline produksi, serta menentukan prioritas pengerjaan berbantuan AI dan Data Science.

---

## 1. Tentang Program

Repositori ini dibuat untuk **Capstone Project Program Asah 2026**, program pengembangan
talenta digital yang diselenggarakan oleh **Dicoding** dan didukung oleh **GoTo**.

- **Program:** Asah 2026 (led by Dicoding, supported by GoTo)
- **Tahap:** Capstone Project
- **ID Tim:** A26-CS117
- **Judul Use Case:** Sistem Informasi Manajemen Produksi dan Pelanggan (CRM & Production Management) GSP Apparel
- **Status Use Case:** Sudah dikonfirmasi oleh UMKM

---

## 2. Ringkasan Proyek

GSP Apparel adalah UMKM konveksi di Gayamsari, Semarang. Pesanan masuk melalui WhatsApp
Business, Instagram, dan toko offline, lalu dicatat secara manual memakai Microsoft Excel
dan Google Drive. Pencatatan yang tersebar membuat data berisiko hilang, status sulit
dilacak, dan prioritas produksi tidak teratur ketika banyak pesanan datang bersamaan.

Proyek ini membangun **MVP sistem manajemen pesanan dan produksi**: admin mencatat atau
mengunggah pesanan, AI merapikan teks pesanan menjadi data terstruktur, model Data Science
memberi skor risiko keterlambatan, lalu pesanan ditampilkan dalam antrean prioritas dan
dashboard produksi. Seluruh alur diuji bersama PIC UMKM memakai data contoh/sintetis.

> Hasil capstone adalah **prototype/MVP** untuk demonstrasi dan validasi, bukan klaim
> dampak bisnis yang sudah tercapai maupun sistem produksi siap pakai.

---

## 3. Studi Kasus UMKM

| Item | Keterangan |
|---|---|
| Nama UMKM | GSP Apparel |
| Bidang usaha | Konveksi |
| Lokasi | Gayamsari, Semarang |
| Lama berjalan | ± 2 tahun |
| PIC UMKM | Rakha Indra Kumara (Staff) |
| Tanggal wawancara | 24 Oktober 2026 |
| Kanal penjualan | WhatsApp Business, Instagram, toko offline |
| Target pelanggan | Organisasi mahasiswa, perusahaan/instansi, sekolah |

**Produk:** kemeja PDH organisasi, jaket angkatan, vest, kaos, lanyard, ID card, plakat, pin.

**Proses bisnis saat ini:**

1. Pelanggan menghubungi via WhatsApp Business/Instagram atau datang ke toko.
2. Pelanggan menentukan spesifikasi: bahan, warna, desain, ukuran, jumlah, anggaran.
3. Desain dan detail dikirim/dikumpulkan via Google Drive.
4. Admin mencatat pesanan dan status memakai Microsoft Excel.
5. Produksi dikerjakan bersama penjahit (termasuk proses bordir).
6. Produk dikirim (gratis ongkir wilayah Jawa); revisi/komplain maksimal 5 hari.

**Masalah utama:**

- Data pesanan di Excel **berisiko hilang** (pernah hampir hilang).
- Sulit **melacak status dan timeline** saat banyak pesanan masuk bersamaan.
- Sulit **menentukan prioritas** pengerjaan; kapasitas mesin bordir terbatas
  **± 12 pcs per proses**.
- Keterlambatan berujung pada komplain pelanggan.
- Kebutuhan website portofolio promosi dicatat sebagai **pengembangan terpisah
  di luar scope capstone**.

**Dampak:** waktu admin terbuang untuk memperbarui spreadsheet manual, prioritas pengerjaan
tidak teratur, risiko keterlambatan meningkat, dan potensi komplain pelanggan.

---

## 4. Solusi dan Alur Utama MVP

```
Admin login
  -> input manual / unggah teks WhatsApp-Excel
  -> AI parsing teks menjadi draf terstruktur (nama, item, jumlah, tenggat, catatan)
  -> admin meninjau & mengoreksi hasil AI
  -> simpan ke database
  -> model Data Science menghitung skor risiko keterlambatan
  -> antrean prioritas + dashboard produksi
  -> update status produksi (Belum Dikerjakan / Sedang Dikerjakan / Selesai / Dikirim)
```

Model AI dan Data Science diakses aplikasi melalui **REST API backend**
(FastAPI/Flask), bukan langsung dari frontend.

**Fitur wajib MVP:**

- Autentikasi admin.
- CRUD pesanan dan unggah teks/Excel.
- AI parsing teks pesanan menjadi data terstruktur.
- Klasifikasi intent minimal 4 kelas: tanya produk, pemesanan, keluhan, lainnya.
- Skor risiko keterlambatan beserta indikator/alasan.
- Antrean prioritas dan dashboard ringkas.
- Update status produksi.
- REST API (FastAPI/Flask) dengan dokumentasi Swagger.

**Di luar scope:**

- Website portofolio (landing page, katalog, CTA, daftar harga) — pengembangan terpisah.
- Pembayaran online dan akuntansi.
- Integrasi penuh WhatsApp Business API (MVP memakai unggah/copy-paste teks).
- Akses pelanggan untuk mengecek status sendiri.
- Aplikasi mobile native dan migrasi total data lama.

> Halaman **Keuangan** pada prototipe saat ini hanya eksplorasi UI dan **di luar scope MVP**;
> fitur keuangan tidak termasuk deliverable capstone.

---

## 5. Sumber Daya Proyek (Tech Stack)

Keberhasilan pengembangan sistem manajemen pesanan dan produksi GSP Apparel didukung oleh
pemilihan sumber daya teknologi yang sesuai kebutuhan setiap learning path, yaitu **AI Full-Stack Web Developer**, **Next Gen AI Engineer**, dan **Data Science Specialist**. Sumber daya
meliputi bahasa pemrograman, framework, library, API, model, database, layanan deployment,
dataset, serta dokumentasi teknis.

Dalam pengembangan sistem, aplikasi dibangun secara **terpisah (decoupled)** dengan **Frontend menggunakan Vite** (`frontend/`, React 19, TypeScript, Tailwind CSS v4, dan **Axios**) dan **Backend menggunakan Express.js** (`backend/`, TypeScript, **Joi** untuk validasi skema, **Axios**, serta Prisma ORM + PostgreSQL) — **bukan Next.js**. Database **PostgreSQL** dirancang siap deploy pada **Supabase** termasuk dukungan pencarian kemiripan berbasis vektor (**`pgvector`**; lihat kajian teknis di [`docs/database-supabase-pgvector.md`](docs/database-supabase-pgvector.md)). Layanan Generative AI (parsing pesanan, chatbot WhatsApp Business terpadu, laporan otomatis AI) dan model Data Science diakses **melalui Backend Express.js**, bukan langsung dari Frontend. Pengujian memakai data contoh/sintetis; data pribadi pelanggan dan informasi sensitif tidak digunakan tanpa izin.

| Kategori | Teknologi/Sumber Daya | Fungsi | Status Akses | Catatan/Batas |
|---|---|---|---|---|
| Frontend (Decoupled) | **Vite**, React 19, React Router, Tailwind CSS v4, Axios | Antarmuka web admin responsif (desktop & ponsel) dengan bundler **Vite** (bukan Next.js) dan networking call Axios ke `/api/v1/*`. | Open source, tersedia | Berjalan terpisah di `frontend/`; siap deploy Netlify / Cloudflare Pages. |
| Backend (Decoupled) | **Express.js**, Node.js, Joi, Axios, Prisma ORM | REST API berversi (`/api/v1/*`), autentikasi admin, manajemen Customer & pesanan (termasuk pengiriman bertahap), webhook WhatsApp Business, validasi Joi, serta gerbang ke layanan Gen AI & Data Science. | Open source, tersedia | Berjalan terpisah di `backend/`; dokumentasi OpenAPI tersedia di `/api/v1/docs`. |
| Database & Vector | **PostgreSQL** (Lokal / **Supabase** + **`pgvector`**) | Menyimpan `customers`, `orders`, `order_shipments`, `order_item_details`, `order_status_histories`, `whatsapp_messages`, `ai_parse_logs`, `ai_reports`, `risk_assessments`, dan `knowledge_documents` (vector search). | Supabase Free Tier / Lokal | Lihat kajian & panduan aktivasi `pgvector` di `docs/database-supabase-pgvector.md`. |
| Authentication | Signed HMAC Session (httpOnly Cookie + Bearer Token) | Login untuk membatasi akses dashboard dan pengelolaan pesanan kepada admin, mendukung deployment cross-origin. | Tersedia | Satu role (`ADMIN`); sesi persisten meski halaman di-refresh. |
| Generative AI | FastAPI Gen AI / Gemini API (via Backend) | Mengolah teks pesanan WhatsApp/Instagram/CSV menjadi data terstruktur & klasifikasi intent (Pemesanan, Tanya Produk, Keluhan, Lainnya). | Diakses melalui Backend | Riwayat tersimpan di `ai_parse_logs`; penanganan error jelas & fallback terinformasi. |
| Data Science | Python, pandas, scikit-learn / Baseline Model (via Backend) | Prediksi skor risiko keterlambatan (0–100), kategori risiko, kapasitas mesin bordir (@12 pcs), dan rekomendasi prioritas. | Open source, tersedia | Tampil pada Dashboard, Antrean & Timeline, serta Detail Pesanan. |
| Deployment (Free Tier) | Netlify / Cloudflare Pages (FE), Render (BE), Neon (DB) | Deploy aplikasi publik agar dapat diakses dari browser desktop maupun ponsel. | Free tier | Konfigurasi siap pakai di `render.yaml`, `frontend/netlify.toml`, `docs/deployment.md`. |
| Dokumentasi & Kontrak | Git, GitHub, OpenAPI (`/api/v1/docs`), Mockup & Kontrak API | Mockup sebelum pengembangan (`docs/mockup-and-design.md`) dan kontrak API tim FE/BE/GenAI/DS (`docs/api-contract.md`). | Tersedia | Repo bersama dengan riwayat Git terkelola. |

---

## 6. Uraian Rencana Penugasan Setiap Anggota

Tugas dibagi sesuai learning path dan dapat dikerjakan lintas learning path. Setiap fitur
dikerjakan di cabang tersendiri dan digabung melalui peninjauan kode anggota lain.

| Nama | ID Peserta | Learning Path | Rencana Penugasan |
|---|---|---|---|
| **Atha Renata** | fs338b6x0276 | AI Full-Stack Developer | Penanggung jawab pengujian dan integrasi frontend-backend. Membantu backend (CRUD pesanan, pembaruan status, dan logika antrean prioritas) bersama Wika; menghubungkan halaman frontend Alisha ke API backend; menyusun skenario dan data uji, menguji alur utama end-to-end, mencatat dan melacak bug, serta menyiapkan skenario demo. |
| **Alisha Fatima Putri Kurniawan** | fs200b6x0149 | AI Full-Stack Developer | Penanggung jawab frontend. Merancang wireframe dan antarmuka admin, membangun halaman daftar pesanan, formulir pesanan, halaman peninjauan hasil AI parsing, tampilan antrean dan timeline dengan indikator tenggat, serta dashboard ringkasan, serta menghubungkan antarmuka ke API. |
| **Wika Dwi Aprilia** | fs338b6x1778 | AI Full-Stack Developer | Penanggung jawab komunikasi dengan PIC UMKM dan backend. Merancang skema PostgreSQL, autentikasi admin, CRUD pesanan, pembaruan status, dan logika antrean prioritas pada Express REST API; mengintegrasikan web dengan database dan layanan AI bersama Ilham; menyampaikan konfirmasi scope, jadwal demo, dan feedback kepada PIC. |
| **Febri Nur Ardian Syah** | ds631b6y0607 | Data Science Specialist | Menyusun data dictionary dan generator data pesanan sintetis (aturan kapasitas dan durasi tahap divalidasi dengan PIC); EDA; feature engineering; membangun dan mengevaluasi model skor risiko keterlambatan terhadap baseline; menyerahkan model dan fungsi inferensi kepada Ilham; menulis insight Data Science. |
| **Kaila Talitha Putri** | ae200b6x0859 | AI Engineer | Merancang skema JSON dan prompt parsing pesanan, menyusun contoh uji (teks WhatsApp dan Excel sintetis), membandingkan minimal dua model Gen AI, mengevaluasi akurasi ekstraksi, dan menulis README perbandingan model. |
| **Ilham Dwipangga Sunarko Putra** | ae338b6y0782 | AI Engineer | Penanggung jawab integrasi layanan AI dan deployment. Membangun layanan FastAPI (endpoint parse-order dan risk-score) beserta Swagger, validasi skema, penanganan error, pengelolaan API key, dan deployment layanan AI. |

**Tanggung jawab lintas peran:**

| Tanggung Jawab | Penanggung Jawab |
|---|---|
| Komunikasi dengan PIC UMKM | Wika Dwi Aprilia |
| Integrasi Pekerjaan | Kaila Talitha Putri |
| Pengujian | Atha Renata |
| Hasil Akhir | Febri Nur Ardian Syah |

---

## 7. Jadwal Pengerjaan

Jadwal disusun berdasarkan pembagian tugas dan kesepakatan seluruh anggota tim dengan
mempertimbangkan alokasi waktu dan tanggung jawab masing-masing.

| Tahap | Tanggal |
|---|---|
| **W1** | 20–26 Nov 2026 |
| **W2** | 27 Nov–3 Des 2026 |
| **W3** | 4–10 Des 2026 |
| **W4** | 11–20 Des 2026 |
| **W5** | 24–31 Des 2026 |

| Aktivitas/Milestone | PIC | Minggu |
|---|---|---|
| Pembagian peran tim, setup repository dan penentuan workflow kolaborasi. | Semua Anggota | W1 |
| Meeting mingguan untuk koordinasi, pembagian tugas, dan evaluasi progres. | Semua Anggota | W1–W5 |
| Konfirmasi alur produksi, kebutuhan data pesanan, dan durasi setiap tahap produksi kepada PIC UMKM. | Wika, Febri | W1–W2 |
| Merancang wireframe dan antarmuka admin: dashboard, daftar pesanan, formulir pesanan, serta halaman peninjauan hasil AI parsing. | Alisha | W1 |
| Inisiasi proyek, setup database PostgreSQL, penyusunan skema database, dan autentikasi admin. | Wika | W1–W2 |
| Menentukan struktur JSON, prompt, serta alur kerja Generative AI untuk parsing informasi dan pesanan. | Kaila | W1–W2 |
| Menyusun Data Dictionary dan generator data pesanan sintetis berdasarkan kebutuhan sistem. | Febri | W1–W2 |
| Mengembangkan backend API untuk pengelolaan data pesanan dan autentikasi admin. | Wika | W2 |
| Mengembangkan fitur CRUD pesanan, pembaruan status, dan logika antrean prioritas produksi. | Wika, Atha | W2–W3 |
| Mengembangkan antarmuka daftar pesanan dan formulir input pesanan pada halaman admin. | Alisha | W2–W3 |
| Menyiapkan contoh data pesanan sintetis dan membandingkan minimal dua model Generative AI untuk mengevaluasi akurasi ekstraksi informasi pesanan. | Kaila | W2–W3 |
| Melakukan EDA, Feature Engineering, serta membangun dan mengevaluasi model skor risiko keterlambatan pesanan terhadap baseline. | Febri | W2–W3 |
| Membangun layanan FastAPI untuk endpoint parsing pesanan dan risk scoring, termasuk dokumentasi Swagger. | Ilham | W2–W3 |
| Mengintegrasikan antarmuka frontend dengan API backend serta layanan AI. | Alisha, Atha, Wika, Ilham | W2–W3 |
| Mengembangkan halaman peninjauan dan perbaikan hasil parsing pesanan sebelum data disimpan. | Alisha, Kaila, Ilham | W3 |
| Mengembangkan tampilan dashboard, produksi, antrean prioritas, dan timeline pesanan dengan indikator tenggat waktu. | Alisha, Wika, Atha | W3 |
| Mengintegrasikan skor risiko keterlambatan ke dalam sistem antrean prioritas produksi. | Febri, Ilham, Wika | W3 |
| Finalisasi alur utama MVP dan deployment prototipe agar siap diuji dan didemonstrasikan. | Semua Anggota | W3 |
| Pengujian alur utama end-to-end, mencatat bug, dan mengevaluasi integrasi fitur. | Atha | W4 |
| Bug fixing dan optimasi sistem berdasarkan hasil pengujian internal. | Semua Anggota | W4 |
| Finalisasi dokumentasi teknis, README, dan panduan penggunaan. | Semua Anggota | W4 |
| Persiapan skenario demonstrasi dan materi pendukung aplikasi. | Semua Anggota | W4 |
| Demonstrasi akhir prototype kepada pihak UMKM. | Semua Anggota | W5 |

**Keterlibatan PIC UMKM:** konfirmasi alur produksi, kebutuhan data, dan durasi tahap
produksi (W1–W2), serta demonstrasi akhir prototype dan pengumpulan feedback (W5).

> Catatan: Project Plan A26 memakai kolom **W1–W5**, sedangkan ketentuan program meminta alur
> utama selesai paling lambat minggu ke-3 dan narasi risiko menyebut “empat minggu”. Jadwal di
> atas mengikuti tabel A26 apa adanya; perlu diputuskan bila ingin diselaraskan ke 4 minggu.

---

## 8. Rencana Manajemen Risiko dan Isu

Manajemen risiko dilakukan untuk mengantisipasi kendala yang dapat menghambat penyelesaian
dan pengujian MVP selama periode pengerjaan. Risiko ditinjau setiap minggu; kendala dicatat
dan ditindaklanjuti oleh penanggung jawab masing-masing.

### 8.1 Analisis SWOT

| Aspek | Uraian |
|---|---|
| **Strengths** | Cakupan MVP ditentukan berdasarkan kebutuhan UMKM. Tim terdiri dari AI Full-Stack Developer, AI Engineer, dan Data Science Specialist dengan pembagian tugas yang jelas. Hasil parsing dapat ditinjau sebelum disimpan. |
| **Weaknesses** | Waktu pengerjaan terbatas empat minggu. Data awal masih berupa contoh. Integrasi web, AI, dan model risiko membutuhkan koordinasi antar anggota. |
| **Opportunities** | Pencatatan pesanan UMKM yang masih tersebar menjadi peluang membangun sistem manajemen terpusat. Masukan PIC UMKM membantu menyesuaikan alur aplikasi. |
| **Threats** | Keterbatasan kuota API, gangguan hosting, variasi format pesanan, serta keterbatasan waktu PIC UMKM untuk validasi dan demo dapat menghambat pengembangan serta pengujian MVP. |

### 8.2 Risiko dan Rencana Penanganan

| No | Risiko/Isu | Dampak | Pencegahan | Rencana Cadangan | PIC |
|---|---|---|---|---|---|
| 1 | Beban kerja tidak seimbang atau anggota berhalangan | Tugas tertunda dan menghambat pekerjaan anggota lain | Bagi tugas dengan jelas, periksa progres mingguan, sampaikan kendala lebih awal | Bagi ulang tugas dan tunda penyempurnaan yang tidak mempengaruhi fungsi wajib MVP | Semua |
| 2 | Kuota API habis atau layanan AI tidak dapat diakses | Parsing dan klasifikasi intent tidak dapat digunakan | Pantau penggunaan API dan batasi pemanggilan yang tidak diperlukan | Gunakan API alternatif atau input manual; mock sementara untuk uji integrasi | Ilham |
| 3 | AI salah membaca isi pesanan | Item, jumlah, atau tenggat yang masuk ke sistem tidak sesuai | Uji berbagai contoh teks dan sediakan tahap pemeriksaan hasil sebelum disimpan | Admin memperbaiki hasil parsing melalui form pesanan | Kaila |
| 4 | Variasi data dummy belum mencakup berbagai kondisi pesanan | Kesalahan sistem pada kondisi tertentu belum terdeteksi saat pengujian | Buat variasi item, jumlah, tenggat, serta isian yang salah/tidak lengkap sesuai format pesanan | Tambahkan data uji berdasarkan kekurangan yang ditemukan | Febri |
| 5 | Integrasi web, layanan AI, dan model risiko bermasalah | Alur utama belum dapat diuji dari awal hingga akhir | Sepakati format request/response sejak awal, lakukan uji integrasi bertahap | Fokuskan perbaikan pada alur utama dan gunakan mock sementara | Wika |
| 6 | PIC UMKM tidak tersedia pada jadwal validasi atau demo | Pemeriksaan alur dan pemberian feedback tertunda | Sepakati jadwal lebih awal dan kirim bahan sebelum pertemuan | Kirim rekaman demo beserta pertanyaan tertulis dan jadwalkan ulang | Atha |
| 7 | Web tidak dapat diakses setelah deployment | Pengujian dan demo melalui browser terganggu | Lakukan deployment lebih awal dan periksa login, database, serta akses API sebelum demo | Kembalikan ke versi yang berjalan; demo lokal sementara | Wika |
| 8 | Data pengujian hilang atau rusak | Pengujian terganggu dan perlu diulang | Simpan salinan dataset dummy dan periksa proses penyimpanan data | Muat ulang dataset dummy dan ulangi pengujian terdampak | Alisha |

---

## 9. Indikator Keberhasilan

**Validasi selama capstone:**

- Admin dapat menjalankan alur utama dari input pesanan sampai pembaruan status tanpa bantuan tim.
- Admin dapat menambah pesanan, memperbarui status, melihat antrean prioritas, dan melihat skor risiko.
- Saat demonstrasi: seluruh pesanan contoh tampil dalam satu tampilan, status dan tenggat benar,
  antrean prioritas masuk akal, hasil AI sesuai setelah ditinjau, dan skor risiko konsisten
  dengan tenggat dan kapasitas.
- Perbandingan minimal 2 model/konfigurasi, sumber data, dan metrik evaluasi terdokumentasi di README.
- Feedback UMKM tentang kesesuaian solusi, kemudahan penggunaan, dan hal yang perlu diperbaiki tercatat.

**Potensi indikator bisnis (jika diimplementasikan, tidak diklaim tercapai pada prototype):**
efisiensi waktu monitoring, berkurangnya pekerjaan manual, berkurangnya risiko kehilangan data,
dan berkurangnya komplain akibat keterlambatan.

---

## 10. Struktur Repositori & Dokumen Teknis

```
ai-service/                   # Layanan FastAPI: AI Order Parsing (Gemini + Intent Model) & Model Risiko (Random Forest)
  app/                        # main.py, config.py, routers/, schemas/, services/, prompts/
  models/                     # intent_model.joblib, risk_model.joblib
  tests/                      # Pytest suite (138 unit test)
backend/                      # Decoupled Express REST API (/api/v1/*)
  prisma/
    schema.prisma             # Skema PostgreSQL (orders, items, status_histories, ai_parse_logs, risk_assessments)
    migrations/
    seed.ts                   # Seed admin, 8 produk master, dan data pesanan sintetis
  src/
    config/env.ts
    lib/                      # prisma, auth, password, order-mapper, ai-service (Axios: parsing), risk-service (Axios: model risiko ai-service), openapi
    middlewares/              # requireAdmin, Joi validateBody/validateQuery, centralized errorHandler
    validators/schemas.ts     # Schema validation menggunakan Joi
    routes/                   # health, auth, products, dashboard, queue, orders, ai
frontend/                     # Decoupled Vite + React 19 + Tailwind CSS v4 + Axios
  netlify.toml                # Konfigurasi deploy Netlify Free Tier
  public/_redirects           # SPA fallback Netlify / Cloudflare Pages
  src/
    App.tsx                   # React Router v7 routes
    main.tsx                  # Entry point Vite
    index.css                 # Tailwind v4 + sistem desain responsif GSP Apparel
    lib/                      # api-client.ts (Axios), api.ts, types, constants, format
    components/               # auth, layout, orders, forms, detail, overlays, pages, ui
scripts/
  dev-ai.mjs                  # Launcher lintas-platform untuk menjalankan ai-service saat pnpm dev
docs/
  mockup-and-design.md        # Mockup/wireframe & keputusan desain responsif
  api-contract.md             # Kontrak API FE <-> Express <-> Gen AI <-> Data Science
  deployment.md               # Panduan deploy free tier (Neon + Render + Netlify/Cloudflare Pages)
render.yaml                   # Blueprint deploy Render Free Tier (Backend Express + AI Service FastAPI)
```

### Route Aplikasi Frontend

| URL | Halaman |
|---|---|
| `/` | Dashboard Produksi + Pengiriman Bertahap + Customer + Analisis Risiko DS + Intent AI |
| `/orders` | Daftar pesanan (cari, filter status/tenggat/pengiriman bertahap, urutkan, paginasi, ekspor CSV) |
| `/orders/new` | Tambah pesanan manual (pilih customer terdaftar / baru, aktifkan pengiriman bertahap, rincian per orang) |
| `/orders/:id` | Detail pesanan, **Edit Pesanan** penuh, **Pesan Ulang**, **Pengiriman Bertahap**, status stepper, rincian, & prediksi risiko DS |
| `/customers` | **Daftar Customer / Pemesan** (pencarian, filter pelanggan repeat order, tambah customer, + pesanan cepat) |
| `/customers/:id` | Detail profil customer, seluruh riwayat pesanan terkait, tambah pesanan baru, & **Pesan Ulang** |
| `/ai` | **AI & WhatsApp**: Rapikan Pesanan, **WhatsApp Business & Chatbot AI Terpadu**, **Laporan Otomatis AI**, & **Vector Search (`pgvector`)** |
| `/queue` | Antrean & timeline produksi (termasuk pesanan `Dikirim Sebagian`) + Rekomendasi Prioritas Data Science |

---

## 11. Menjalankan Proyek

Prasyarat: **Node.js 22+**, **pnpm**, **Python 3.10+**, dan **PostgreSQL** (lokal atau Neon).

```bash
pnpm install
pnpm db:generate
pnpm db:migrate
pnpm db:seed
pnpm dev            # Menjalankan Express API (4000), Vite Frontend (5173), & FastAPI AI Service (8000)
pnpm dev:ai         # Menjalankan layanan FastAPI AI Service saja (http://localhost:8000)
pnpm build          # Build produksi backend & frontend
pnpm typecheck      # Cek TypeScript backend & frontend
```

**Akun demo:**

```
Email    : admin@gspapparel.id
Password : admin123
```

---

## 12. Status Pengembangan

**Sudah diterapkan:**

- Arsitektur **decoupled**: Frontend (**Vite** + React 19 + Tailwind CSS v4 + **Axios**) terpisah dari Backend (**Express.js** + `/api/v1/*` + **Joi** + Prisma ORM) — bukan Next.js.
- Penyimpanan persisten di **PostgreSQL** (siap **Supabase** + ekstensi **`pgvector`**) meliputi `users`, `customers`, `products`, `orders`, `order_shipments`, `order_item_details`, `order_status_histories`, `whatsapp_messages`, `ai_parse_logs`, `ai_reports`, `risk_assessments`, dan `knowledge_documents`.
- **Manajemen Data Customer & Repeat Order:** setiap pesanan tertaut ke `customers`, halaman *Daftar Customer* & *Detail Customer*, dukungan tambah pesanan langsung & *Pesan Ulang*, serta **Edit Pesanan penuh** kapan saja.
- **Pengiriman Bertahap / Parsial:** status `Dikirim Sebagian` (`DIKIRIM_SEBAGIAN`) tetap aktif di Dashboard, Daftar Pesanan, dan Antrean Prioritas bersama pencatatan tahap pengiriman (`order_shipments`) & pemantauan sisa kirim.
- **Integrasi WhatsApp Business & AI Chatbot Terpadu + Laporan Otomatis AI:** webhook Meta Cloud API (`/api/v1/whatsapp/webhook`) & simulator terintegrasi satu pipeline dengan AI Chatbot (didukung Vector Search RAG) dan generator **Laporan Otomatis AI** (`/api/v1/ai/reports/generate`).
- Hasil tim **Data Science** (distribusi risiko, skor 0–100, rekomendasi prioritas, kapasitas mesin bordir @12 pcs, dan riwayat penilaian risiko) tampil pada Dashboard, Antrean & Timeline, serta Detail Pesanan.
- Dokumentasi kajian Supabase & pgvector (`docs/database-supabase-pgvector.md`), mockup (`docs/mockup-and-design.md`), kontrak API (`docs/api-contract.md` + `/api/v1/docs`), dan konfigurasi deployment free tier (`render.yaml`, `frontend/netlify.toml`, `docs/deployment.md`).

---

## 13. Data dan Privasi

- Pengembangan dan pengujian memakai **data contoh/sintetis**.
- Tidak menggunakan data pribadi/kontak pelanggan asli maupun laporan keuangan internal UMKM.
- Jangan menuliskan kata sandi, API key, atau data pribadi ke dalam repositori.
- Data dummy hanya untuk keperluan pengembangan dan pengujian prototype.

---

## 14. Atribusi

Proyek ini merupakan bagian dari **Capstone Project Asah 2026**, program yang
**dipimpin oleh Dicoding** dan **didukung oleh GoTo**.
Tim **A26-CS117** — Sistem Informasi Manajemen Produksi dan Pelanggan (CRM & Production Management) GSP Apparel.
