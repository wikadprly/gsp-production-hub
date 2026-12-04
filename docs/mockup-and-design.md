# Mockup & Keputusan Desain — GSP Apparel Production Hub

Dokumen ini mendokumentasikan rancangan wireframe/mockup sebelum pengembangan, keputusan desain antarmuka, serta strategi responsivitas khusus untuk kebutuhan admin produksi UMKM konveksi **GSP Apparel (Semarang)**.

---

## 1. Persona Pengguna & Konteks Penggunaan

- **Pengguna utama:** Admin produksi & operasional GSP Apparel (mis. PIC UMKM).
- **Perangkat:** Laptop/desktop di meja admin toko untuk input massal & pemantauan timeline, serta **ponsel** saat mengecek antrean di area penjahit/bordir.
- **Kebutuhan kritis di lapangan:**
  1. Memindahkan chat WhatsApp/CSV pelanggan menjadi pesanan terstruktur tanpa salah salin ukuran/jumlah.
  2. Melihat pesanan mana yang paling rawan terlambat berdasarkan kapasitas mesin bordir (**12 pcs per proses**).
  3. Mengubah status produksi cepat dalam 1–2 klik dan langsung melihat tanda keberhasilan/kegagalan aksi.

---

## 2. Keputusan Desain Visual (Bukan Template Umum)

| Elemen | Keputusan Desain | Alasan Kontekstual UMKM Konveksi |
|---|---|---|
| **Palet Utama** | Sky Blue (`#0284c7`, `#38bdf8`) di atas latar bersih `#f7fafc` & kartu putih `#ffffff` | Kontras tinggi dan menenangkan mata untuk admin yang membaca ratusan baris pesanan harian. |
| **Semantik Risiko** | Hijau (`#16a34a`) = Rendah, Kuning/Amber (`#d97706`) = Sedang, Merah (`#dc2626`) = Tinggi | Memudahkan pemindaian cepat prioritas produksi tanpa perlu membaca seluruh angka skor terlebih dahulu. |
| **Penanda Tinjauan AI** | Banner peringatan kuning + label `Perlu dicek` + checkbox konfirmasi wajib sebelum simpan | Mencegah admin menyimpan data keliru dari hasil ekstraksi Gen AI (*human-in-the-loop*). |
| **Tipografi** | `Inter` (400–800) dengan hierarki angka tebal (`tabular` readability) | Angka jumlah pcs, skor risiko 0–100, dan tenggat waktu langsung menonjol di layar kecil maupun besar. |
| **Navigasi Ganda Responsif** | Sidebar tetap (`242px`) di desktop, berubah menjadi **Bottom Navigation Bar 5-tab** di layar ponsel (`<= 768px`) | Admin dapat mengoperasikan aplikasi dengan satu ibu jari di ponsel saat berkeliling ruang produksi. |
| **Umpan Balik Aksi** | Skeleton loader, spinner tombol, Toast (`success`/`error`/`info`), dan Error Banner dengan tombol *Coba Lagi* | Pelaku UMKM selalu tahu apakah sistem sedang memproses, berhasil menyimpan ke database, atau gagal menghubungi layanan AI/DS. |

---

## 3. Wireframe / Mockup Layar Utama

### 3.1 Dashboard Produksi (`/` — Desktop)

```text
+---------------+-----------------------------------------------------------------+
| [G] GSP       | GSP Apparel · Semarang                 [?] [GA] Admin GSP       |
| Order System  +-----------------------------------------------------------------+
|               | Dashboard Produksi                          [ + Tambah Pesanan ]|
| > Dashboard   |                                                                 |
|   Pesanan     | +-------------------------------------------------------------+ |
|   Antrean     | | [Spark] Rapikan Pesanan dengan AI                           | |
|   Tambah      | | [ Textarea: Tempel pesan WA / CSV...                      ] | |
|   Rapikan AI  | | [Unggah CSV/TXT]                       [ Rapikan dengan AI ]| |
|               | +-------------------------------------------------------------+ |
|               |                                                                 |
|               | [Pengajuan] [Diterima] [Produksi] [Selesai] [Dikirim]           |
|               |                                                                 |
|               | [Mendekati Tenggat] [Terlambat] [Beban Produksi & Bordir @12]   |
|               |                                                                 |
|               | +-----------------------------------+-------------------------+ |
|               | | Analisis Risiko & Rekomendasi DS  | Ringkasan Intent Gen AI | |
|               | | - Bar Tinggi / Sedang / Rendah    | [Pemesanan] [Tanya]     | |
|               | | - Rekomendasi Aksi Prioritas      | [Keluhan]   [Lainnya]   | |
|               | +-----------------------------------+-------------------------+ |
|               |                                                                 |
|               | +-------------------------------------------------------------+ |
|               | | Antrean Prioritas (Top 5 Risiko Tertinggi)    Lihat semua > | |
|               | | Pemesan | Produk | Tenggat | Sisa | Risiko + Alasan         | |
|               | +-------------------------------------------------------------+ |
|               |                                                                 |
| [?] Panduan   |                                                                 |
| [->] Keluar   |                                                                 |
+---------------+-----------------------------------------------------------------+
```

### 3.2 Rapikan Pesanan dengan AI (`/ai`)

```text
+-----------------------------------------------------------------------+
| Rapikan Pesanan dengan AI                                             |
| (1) Tempel  -->  (2) Proses (Backend)  -->  (3) Tinjau  --> (4) Simpan|
|                                                                       |
| [Contoh Pesanan WA] [Contoh Tanya Produk] [Contoh Keluhan]            |
| Kanal Sumber: [ WhatsApp Business v ]                                 |
| [ Textarea pesan pelanggan / unggah CSV/TXT                         ] |
|                                      [ Batal ]  [ Rapikan dengan AI ] |
+-----------------------------------------------------------------------+
| Riwayat Layanan Gen AI (Database: ai_parse_logs)                      |
| Filter: [ Semua Intent v ] [ Semua Status v ]                         |
| Waktu & Kanal | Ringkasan Pesan | Intent AI | Model | Status & Kode   |
+-----------------------------------------------------------------------+
```

### 3.3 Antrean & Timeline Produksi (`/queue`)

```text
+-----------------------------------------------------------------------+
| Antrean & Timeline Produksi                                           |
| [ Total Pesanan Aktif (Tinggi/Sedang/Rendah) ] [ Kapasitas 12 pcs ]   |
|                                                                       |
| Rekomendasi Prioritas Data Science                                    |
| - [High] Dahulukan GSP-xxxx (Skor xx/100)               [Detail ->]   |
| - [High] Antrean Mesin Bordir Melebihi Kapasitas                      |
|                                                                       |
| Timeline Produksi                 (o) Rendah  (o) Sedang  (o) Tinggi  |
| #1 BEM Nirmala   |=========[ 8 proses ]=========| [Terlambat] [Prod v]|
| #2 HMJ Ekonomi   |=====[ 4 proses ]=====|                     [Ditr v]|
+-----------------------------------------------------------------------+
```

### 3.4 Tampilan Mobile (`<= 768px`)

```text
+-----------------------------------+
| GSP Apparel · Semarang   [?] [GA] |
+-----------------------------------+
| Dashboard Produksi                |
| [ + Tambah Pesanan              ] |
|                                   |
| +-------------------------------+ |
| | Rapikan Pesanan dengan AI     | |
| | [ Textarea ...              ] | |
| | [ Rapikan dengan AI         ] | |
| +-------------------------------+ |
| [Pengajuan]      [Diterima]       |
| [Produksi]       [Selesai]        |
|                                   |
| [Analisis Risiko Data Science]    |
| [Tabel Scroll Horizontal]         |
+-----------------------------------+
| Beranda|Pesanan|Tambah| AI |Antre |
+-----------------------------------+
```

---

## 4. Alur Pengguna End-to-End

```mermaid
flowchart LR
  A["Login Admin"] --> B["Dashboard Produksi"]
  B --> C["Input Manual / Tempel Chat WA"]
  C --> D["Express API /api/v1/ai/parse"]
  D --> E["Simpan Log AI ke PostgreSQL"]
  D --> F["Admin Tinjau & Koreksi Draf"]
  F --> G["Simpan Pesanan (Joi Validation)"]
  G --> H["Hitung Skor Risiko Data Science"]
  H --> I["Antrean Prioritas & Timeline"]
  I --> J["Update Status Produksi + Riwayat"]
```
