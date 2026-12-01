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

Dalam pengembangan MVP, tim memanfaatkan Next.js, React, dan Tailwind CSS untuk aplikasi web,
PostgreSQL untuk penyimpanan data, serta Gemini API atau OpenAI API untuk pemrosesan teks
Generative AI. Model Data Science dikembangkan dengan Python dan Scikit-learn, lalu disajikan
sebagai REST API menggunakan FastAPI atau Flask. Pengujian awal memakai data contoh/sintetis;
data pribadi pelanggan dan informasi sensitif tidak digunakan tanpa izin.

| Kategori | Teknologi/Sumber Daya | Fungsi | Status Akses | Catatan/Batas |
|---|---|---|---|---|
| Frontend | Next.js, React, Tailwind CSS | Membangun antarmuka web admin yang responsif: login, dashboard pesanan, daftar antrean produksi, dan detail pesanan. | Open source, tersedia | Difokuskan pada kebutuhan admin; akses lewat browser desktop maupun mobile. |
| Backend | Next.js API Routes, Node.js, Zod | Mengelola proses bisnis dan komunikasi antara frontend, database, serta layanan AI/Data Science. Zod memvalidasi data masuk. | Open source, tersedia | API disesuaikan dengan kebutuhan MVP: pengelolaan pesanan dan pembaruan status. |
| Database | PostgreSQL (Neon) | Menyimpan pesanan, informasi produksi, status, riwayat pemrosesan AI, serta hasil prediksi risiko. | Akun Neon tim | Data contoh/sintetis; kapasitas mengikuti ketentuan Neon. |
| Authentication | NextAuth/Auth.js atau autentikasi sederhana | Login untuk membatasi akses dashboard dan pengelolaan pesanan kepada admin. | Tersedia | Satu role (admin); belum multi-level. |
| Generative AI | Gemini API / OpenAI API | Mengolah teks pesanan WhatsApp/Excel menjadi data terstruktur dan klasifikasi intent (pesanan baru, tanya produk, keluhan, lainnya). | API key tim; kuota terbatas | Ada fallback mock response / pemeriksaan manual bila AI bermasalah. |
| Data Science | Python, pandas, scikit-learn, Jupyter Notebook | Eksplorasi data, preprocessing, feature engineering, pelatihan, dan evaluasi model risiko keterlambatan. | Open source, tersedia | Dataset contoh/sintetis; prediksi sebagai pendukung prioritas produksi. |
| Model Serving | FastAPI / Flask | REST API untuk layanan Generative AI dan model Data Science agar diakses backend aplikasi. | Open source, tersedia | Endpoint sesuai MVP, dilengkapi Swagger/OpenAPI. |
| Deployment | Vercel, Railway/Render | Deploy aplikasi web dan layanan backend/API agar MVP dapat diakses dan diuji lewat browser. | Akun tim | Memakai free tier bila tersedia; kapasitas mengikuti batas platform. |
| Dokumentasi dan Version Control | Git, GitHub, Swagger/OpenAPI, README | Mengelola kode, mencatat perubahan, kolaborasi, serta dokumentasi penggunaan dan integrasi API. | Tersedia | Repo bersama; dokumentasi mencakup instalasi, konfigurasi, dan penggunaan. |
| Data | Contoh percakapan WhatsApp dan data pesanan sintetis | Bahan pengembangan, pengujian parsing pesanan, klasifikasi intent, serta pelatihan/evaluasi model prediksi keterlambatan. | Disediakan tim | Tidak memakai data pribadi pelanggan asli; sumber data dicantumkan di README. |
| Referensi Teknis | Dokumentasi Next.js, React, scikit-learn, Gemini/OpenAI API, FastAPI | Acuan implementasi fitur, penggunaan library, integrasi layanan, dan penyelesaian kendala teknis. | Publik | Dokumentasi resmi dan referensi relevan. |
| Komunikasi dan Kolaborasi | WhatsApp, Google Meet, Google Drive | Koordinasi tim, diskusi progres, pembagian tugas, penyimpanan dokumen, dan pertukaran file. | Tersedia | Komunikasi internal tim dan penyimpanan dokumen proyek. |

---

## 6. Uraian Rencana Penugasan Setiap Anggota

Tugas dibagi sesuai learning path dan dapat dikerjakan lintas learning path. Setiap fitur
dikerjakan di cabang tersendiri dan digabung melalui peninjauan kode anggota lain.

| Nama | ID Peserta | Learning Path | Rencana Penugasan |
|---|---|---|---|
| **Atha Renata** | fs338b6x0276 | AI Full-Stack Developer | Penanggung jawab pengujian dan integrasi frontend-backend. Membantu backend (CRUD pesanan, pembaruan status, dan logika antrean prioritas) bersama Wika; menghubungkan halaman frontend Alisha ke API backend; menyusun skenario dan data uji, menguji alur utama end-to-end, mencatat dan melacak bug, serta menyiapkan skenario demo. |
| **Alisha Fatima Putri Kurniawan** | fs200b6x0149 | AI Full-Stack Developer | Penanggung jawab frontend. Merancang wireframe dan antarmuka admin, membangun halaman daftar pesanan, formulir pesanan, halaman peninjauan hasil AI parsing, tampilan antrean dan timeline dengan indikator tenggat, serta dashboard ringkasan, serta menghubungkan antarmuka ke API. |
| **Wika Dwi Aprilia** | fs338b6x1778 | AI Full-Stack Developer | Penanggung jawab komunikasi dengan PIC UMKM dan backend. Merancang skema PostgreSQL, autentikasi admin, CRUD pesanan, pembaruan status, dan logika antrean prioritas pada API Next.js; mengintegrasikan web dengan database dan layanan AI bersama Ilham; menyampaikan konfirmasi scope, jadwal demo, dan feedback kepada PIC. |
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

## 10. Struktur Repositori

```
src/
  app/
    layout.tsx            # Root layout: AppProvider + AppFrame + globals.css
    page.tsx              # Route "/"        -> Dashboard
    globals.css           # Tailwind v4 + seluruh CSS aplikasi
    orders/
      page.tsx            # Route "/orders"       -> Daftar pesanan
      new/page.tsx        # Route "/orders/new"   -> Tambah pesanan
      [id]/page.tsx       # Route "/orders/[id]"  -> Detail pesanan
    ai/page.tsx           # Route "/ai"      -> Rapikan dengan AI
    finance/page.tsx      # Route "/finance" -> Keuangan (eksplorasi UI)
    queue/page.tsx        # Route "/queue"   -> Antrean & timeline
  components/
    app-provider.tsx      # State global (orders, auth, toast, navigasi)
    app-frame.tsx         # Shell: sidebar, header, nav, login gate, overlay
    auth/                 # login
    layout/               # sidebar, mobile nav, header
    orders/               # tabel pesanan, empty state
    forms/                # order form, details editor, AI paste, paste names
    detail/               # finance card, order details, history
    overlays/             # guide, confirm, toast
    pages/                # dashboard, orders, finance, add, ai, detail, queue
    ui/                   # icon, badges, page title, field, stepper, skeleton
  lib/
    types.ts              # Status, Risk, Page, Order, DetailRow, FinanceData
    constants.ts          # PRODUCTS, STATUSES
    format.ts             # tanggal, mata uang, daysUntil, demo clock
    finance.ts            # financeSummary, finance
    order-form.ts         # OrderFormValues + blankOrderForm
    mock-data.ts          # data pesanan sintetis
```

### Route aplikasi

| URL | Halaman |
|---|---|
| `/` | Dashboard |
| `/orders` | Daftar pesanan |
| `/orders/new` | Tambah pesanan |
| `/orders/[id]` | Detail pesanan |
| `/ai` | Rapikan pesanan dengan AI |
| `/queue` | Antrean & timeline produksi |
| `/finance` | Keuangan (eksplorasi UI, di luar scope MVP) |

---

## 11. Menjalankan Proyek

Prasyarat: **Node.js 22+** dan **pnpm** (lihat `.mise.toml`).

```bash
pnpm install
pnpm dev        # http://localhost:3000
pnpm build      # build produksi
pnpm start      # jalankan hasil build
pnpm typecheck  # cek TypeScript
pnpm format     # oxfmt
```

**Akun demo (prototipe):**

```
Email    : admin@gspapparel.id
Password : admin123
```

> Autentikasi masih di memori (belum terhubung database). Refresh halaman akan keluar sesi.

---

## 12. Status Pengembangan

**Sudah selesai (prototipe frontend):**

- Migrasi dari Vite ke **Next.js 16 App Router** + TypeScript.
- Kode dipecah menjadi modul kecil (`components/`, `lib/`, route per halaman).
- Seluruh halaman MVP sebagai route: dashboard, pesanan, tambah, detail, AI, antrean.
- Alur UI: input pesanan manual, simulasi AI parsing, tinjau & koreksi, antrean prioritas,
  dashboard, update status, riwayat status.
- Data masih **mock/sintetis** (belum ada backend maupun database).

**Berikutnya (sesuai rencana):**

- Backend Next.js API routes + Zod + autentikasi.
- Database PostgreSQL (Neon) untuk pesanan, produksi, dan riwayat AI/prediksi.
- Integrasi Gemini/OpenAI untuk parsing dan klasifikasi intent.
- REST API FastAPI/Flask untuk serving model AI & Data Science (Swagger/OpenAPI).
- Model skor risiko keterlambatan dari tim Data Science.
- Deploy ke Vercel/Railway/Render dan demo ke UMKM.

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
