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
