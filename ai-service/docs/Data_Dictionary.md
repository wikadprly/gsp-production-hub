# Data Dictionary GSP Apparel

## 1. Data Pesanan dan Risiko

| Kolom | Tipe Data | Definisi dan aturan | Contoh |
|---|---|---|---|
| `Tugas` | `object` | Nama atau penanda pesanan. | `BEM NIRMALA 2064` |
| `Progres` | `object` | Status pesanan saat penilaian. Nilainya `Pengajuan`, `Diterima`, `Produksi`, atau `Selesai`. | `Diterima` |
| `Barang` | `object` | Jenis produk yang dipesan. Nilainya `ID Card`, `Jaket Angkatan`, `Kaos`, `Kemeja PDH Organisasi`, `Lanyard`, `Pin`, `Plakat`, atau `Vest`. | `Kaos` |
| `Harga` | `int64` | Harga **per satu unit barang** dalam rupiah. Disimpan sebagai angka bulat positif tanpa awalan Rp atau pemisah ribuan. | `45000` |
| `Jumlah` | `int64` | Jumlah unit barang dalam pesanan. Disimpan sebagai bilangan bulat positif. | `180` |
| `Deadline` | `datetime64[ns]` | Tanggal batas penyelesaian pesanan. | `2026-09-20` |
| `Pembayaran` | `object` | Status pembayaran. Nilainya `DP` atau `Lunas`. | `Lunas` |
| `Tanggal Masuk` | `datetime64[ns]` | Tanggal pesanan masuk pada catatan data sintetis. | `2026-09-17` |
| `Estimasi Durasi (Hari)` | `int64` | Perkiraan total durasi pengerjaan pesanan, dalam hari. | `8` |
| `Risk Score` | `int64` | Skor risiko sintetis dengan rentang 0–100. Kolom ini menjadi target regresi. | `94` |
| `Kategori Risiko` | `object` | Kategori yang diturunkan dari `Risk Score`. Batas kategori tercantum di bagian 2. | `Tinggi` |
| `Waktu Penilaian` | `datetime64[ns]` | Tanggal ketika risiko pesanan dinilai berdasarkan kondisi pesanan pada saat itu. | `2026-09-19` |
| `Estimasi Sisa Pengerjaan (Hari)` | `int64` | Perkiraan durasi yang masih dibutuhkan pada saat penilaian, dalam hari. Nilainya 0 untuk pesanan berstatus `Selesai`. | `8` |

## 2. Fitur Turunan dan Label Model Risiko

| Kolom | Tipe pandas | Peran | Perhitungan atau aturan | Contoh |
|---|---|---|---|---|
| `Sisa Hari Deadline` | `int64` | Fitur input turunan | `Deadline` dikurangi `Waktu Penilaian`, dalam hari. Nilai negatif menunjukkan bahwa tenggat sudah lewat saat penilaian. | `1` |
| `Selisih Waktu Pengerjaan` | `int64` | Fitur input turunan | `Sisa Hari Deadline` dikurangi `Estimasi Sisa Pengerjaan (Hari)`. Nilai negatif menunjukkan kekurangan waktu dibanding estimasi sisa pengerjaan. | `-7` |
| `Risk Score` | `int64` | Label utama (`y`) | Target regresi berupa skor sintetis 0–100 yang dihitung dari aturan simulasi. | `94` |
| `Kategori Risiko` | `object` | Label turunan | Skor bulat 0–33 adalah `Rendah`, 34–66 adalah `Sedang`, dan 67–100 adalah `Tinggi`. Kategori hasil prediksi ditetapkan berdasarkan skor hasil prediksi. | `Tinggi` |

## 3. Data Chat Parsing

| Kolom sumber | Kolom JSONL | Tipe pandas (sumber → siap ekspor) | Tipe JSON | Definisi | Contoh |
|---|---|---|---|---|---|
| `Baris Data Dummy` | `id_chat` | `int64` → `int64` | Bilangan bulat | Nomor baris rujukan pada sheet `Data Dummy`. Dipakai untuk melacak chat dan mencocokkannya dengan hasil parsing. | `1819` |
| `Kalimat` | `chat` | `object` → `string` | String | Teks chat pesanan yang dibaca parser. Untuk ekspor, nilainya diambil dari kolom `Kalimat Bersih` di notebook. | `Halo, saya mau pesan jaket untuk angkatan.` |

## 4. Ground Truth Parsing

Dibangkitkan oleh `scripts/build_ground_truth.py` ke `data/synthetic/ground_truth_parsing.csv` (3.000 baris), `sampel_evaluasi_150.csv` (150 sampel stratified per produk × kelengkapan field, `random_state=42`), dan `sampel_tantangan_30.csv` (30 kasus sulit buatan tangan). Sebuah field hanya diberi label jika nilainya **benar-benar disebut di chat**; jika tidak, nilainya kosong (`null`).

| Kolom | Tipe | Definisi | Aturan pelabelan | Contoh |
|---|---|---|---|---|
| `id_chat` | `int64` / `string` | ID chat; `T01`–`T30` untuk sampel tantangan | Sama dengan `id_chat` di JSONL | `2` |
| `chat` | `string` | Teks chat yang di-parse | Disalin dari JSONL | `saya mau pesan kaus sebanyak 180 buah...` |
| `intent` | `string` | Label intent | Semua chat Data Dummy = `pesanan_baru`; sampel tantangan memuat 4 kelas | `pesanan_baru` |
| `nama_pelanggan` | `string` / null | Nama pemesan | `Tugas` tanpa kode 4 digit, jika muncul di chat | `BEM NIRMALA` |
| `produk` | `string` / null | Kategori produk resmi | `Barang`, jika sinonimnya muncul di chat (mis. kaus → `Kaos`). Multi-item dipisah `\|` | `Kaos` |
| `jumlah` | `Int64` / null | Jumlah barang | `Jumlah`, jika muncul sebagai angka atau kata; `N lusin` = N×12, `N kodi` = N×20 | `180` |
| `satuan` | `string` / null | Satuan setelah jumlah | `pcs` / `buah` / `unit`; lusin & kodi dinormalisasi ke `pcs` | `buah` |
| `deadline` | `string` / null | Tenggat, `YYYY-MM-DD` | `Deadline`, jika salah satu format tanggalnya muncul di chat | `2026-09-20` |
| `tanggal_referensi` | `string` | Tanggal acuan tanggal relatif | `Tanggal Masuk`; sampel tantangan memakai `2026-03-02` | `2026-09-17` |
| `kategori` | `string` | Jenis tantangan (khusus `sampel_tantangan_30`) | Diisi manual | `slang_wa+lusin` |

## 5. Hasil Evaluasi Parsing

Ditulis oleh `scripts/evaluate_parsing.py` ke `data/eval/`.

| File / kolom | Definisi |
|---|---|
| `prediksi_<model>_<prompt>_<sampel>.csv` | Satu baris per chat: `gt_<field>`, `pred_<field>`, `ok_<field>` (benar/salah), `confidence`, `sumber`, `latency_ms`, `error` |
| `ringkasan_evaluasi.csv` | Satu baris per (model, sampel): `acc_<field>`, `halusinasi_<field>` (field tidak disebut di chat tetapi diisi parser), `exact_match` (intent, nama, produk, jumlah, dan deadline semuanya benar), `error_rate`, `latency_mean/p50/p95_ms` |
