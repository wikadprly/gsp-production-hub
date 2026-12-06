# ai-service

Layanan Python (FastAPI) untuk fitur AI GSP Production Hub. Layanan ini tidak mengakses database:
backend Express memanggilnya lewat REST, lalu menyimpan hasilnya. Semua data yang dipakai sintetis.

| Endpoint | Fungsi | Status |
|---|---|---|
| `GET /health` | Status layanan, konfigurasi Gemini, status model risiko | ✅ |
| `POST /parse-order` | Teks chat WhatsApp/Excel → data pesanan terstruktur (Gemini, structured output) | ✅ |
| `POST /risk-score` | Skor risiko keterlambatan (scikit-learn `.joblib`) | belum |

Swagger UI tersedia di `/docs`.

## Menjalankan secara lokal

```bash
cd ai-service
python -m venv .venv
# Windows: .venv\Scripts\activate    |   macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env                  # isi GEMINI_API_KEY
uvicorn app.main:app --reload --port 8000
```

Agar backend memakai layanan ini, isi `AI_SERVICE_URL="http://localhost:8000"` di `backend/.env`.

## Tes

```bash
pytest -q
```

Tes tidak memanggil Gemini sungguhan karena panggilannya di-mock, jadi tidak memakai kuota.

## Konfigurasi (`.env`)

| Variabel | Default | Keterangan |
|---|---|---|
| `GEMINI_API_KEY` | kosong | Jika kosong, `/parse-order` merespons `berhasil=false` |
| `GEMINI_MODEL` | `gemini-3.5-flash` | Nama model Gemini |
| `GEMINI_TIMEOUT_MS` | `10000` | Minimum 10000; Gemini menolak batas waktu di bawah 10 detik |
| `PROMPT_VERSION` | `v1` | Memuat `app/prompts/parse_order_<versi>.txt` |
| `MODEL_PATH` | `models/risk_model.joblib` | Model risiko |
| `ALLOWED_ORIGINS` | `http://localhost:4000,http://localhost:5173` | CORS, pisahkan dengan koma |

## `POST /parse-order`

Request:

```json
{
  "teks": "Sore kak, mau pesan kaus 3 lusin atas nama HMJ Manajemen, deadline 20 Desember. DP dulu ya.",
  "sumber": "whatsapp",
  "tanggal_pesan": "2026-12-05"
}
```

- `teks`: 3–5000 karakter. Nama field `text` juga diterima.
- `sumber`: `whatsapp` (default) atau `excel`.
- `tanggal_pesan`: opsional, default hari ini. Dipakai untuk menghitung deadline relatif seperti "minggu depan".

Response (selalu `200`):

```json
{
  "berhasil": true,
  "data": {
    "intent": "pesanan_baru",
    "tugas": "HMJ Manajemen",
    "barang": "Kaos",
    "jumlah": 36,
    "deadline": "2026-12-20",
    "harga": null,
    "pembayaran": "DP",
    "catatan": null,
    "field_tidak_yakin": []
  },
  "model_ai": "gemini-3.5-flash",
  "versi_prompt": "v1",
  "latency_ms": 1240,
  "pesan_error": null
}
```

Jika gagal (API key kosong atau salah, timeout, kuota habis, output tidak sesuai skema), respons tetap
`200` dengan `berhasil=false`, `data=null`, dan alasan di `pesan_error`. Dengan begitu backend bisa
beralih ke parser cadangan lokal.

Cara kerja:

1. Prompt sistem dimuat dari `app/prompts/parse_order_<PROMPT_VERSION>.txt` dan diisi tanggal pesan serta sumber.
2. Gemini dipanggil dengan `response_schema=HasilParsing`. Enum barang, aturan sinonim, dan konversi
   jumlah (kata → angka, lusin × 12) ditulis di deskripsi field skema, sehingga ikut terkirim ke model.
3. Output divalidasi ulang dengan Pydantic. Contohnya, deadline wajib berformat `YYYY-MM-DD`.
4. Untuk `intent=pesanan_baru`, field wajib yang kosong (`tugas`, `barang`, `jumlah`, `deadline`)
   otomatis ditambahkan ke `field_tidak_yakin`.

Untuk mencoba prompt baru, buat `parse_order_v2.txt` lalu set `PROMPT_VERSION=v2`. Versi prompt
ikut tercatat di setiap respons sehingga hasil evaluasi bisa dibandingkan.

## Data dan evaluasi parsing

Dataset dari tim Data Science ada di `data/synthetic/`. Penjelasan kolomnya ada di
[`docs/Data_Dictionary.md`](../docs/Data_Dictionary.md).

| File | Isi |
|---|---|
| `Data_Dummy_GSP_Apparel.xlsx` | Sheet `Data Dummy` (nilai asli 3000 pesanan) dan `Data Parsing` (chat) |
| `gsp_chat_parsing_input.jsonl` | 3000 chat (`id_chat`, `chat`), ekspor dari `notebooks/Chat_Parsing.ipynb` |
| `ground_truth_parsing.csv` | Kunci jawaban parsing untuk 3000 chat |
| `sampel_evaluasi_150.csv` | 150 chat untuk evaluasi model |
| `sampel_tantangan_30.csv` | 30 chat kasus sulit yang ditulis manual (`scripts/build_sampel_tantangan.py`) |

**Cara kunci jawaban dibuat** (`scripts/build_ground_truth.py`):

- `id_chat` adalah nomor baris Excel di sheet `Data Dummy`, sehingga setiap chat terhubung ke nilai aslinya.
- Banyak chat sengaja tidak lengkap. Nilai dari Excel hanya menjadi jawaban jika field itu memang
  disebut di chat; jika tidak disebut, jawabannya `null`. Dengan begitu model yang mengarang nilai
  dihitung salah (halusinasi).
- Nilai yang disebut di chat juga diparse dengan regex lalu dibandingkan dengan Excel (termasuk
  lusin × 12 dan angka dalam kata). Hasilnya 0 dari 3000 baris tidak konsisten.
- `tugas` diharapkan tanpa kode angka (`BEM NIRMALA 2064` → `BEM NIRMALA`). Kode angka memang tidak
  pernah muncul di chat.
- Chat sintetis tidak pernah menyebut harga atau status bayar, jadi jawaban untuk keduanya selalu `null`.
- `tanggal_pesan` diambil dari kolom `Tanggal Masuk`.
- Sampel 150 diambil stratified berdasarkan pola kelengkapan field (`TBJD` = tugas, barang, jumlah,
  deadline semuanya disebut; `-BJD` = tanpa tugas, dst.), dengan `random_state=42`.

```bash
python scripts/build_ground_truth.py          # buat ulang ground truth + sampel
python scripts/evaluate_parsing.py --limit 5  # uji cepat 5 chat (butuh GEMINI_API_KEY)
python scripts/evaluate_parsing.py            # evaluasi penuh 150 chat
python scripts/evaluate_parsing.py --model gemini-3.5-flash-lite   # bandingkan model lain
python scripts/build_sampel_tantangan.py      # buat ulang sampel tantangan
python scripts/evaluate_parsing.py --sampel data/synthetic/sampel_tantangan_30.csv
```

**Sampel tantangan** melengkapi sampel 150 dengan kasus yang tidak ada di data sintetis:
- pertanyaan produk, keluhan, dan pesan lain
- harga (termasuk harga total) dan pembayaran
- singkatan, typo, lusin, dan kodi
- tanggal relatif dan pergantian tahun
- barang di luar katalog dan pesanan dengan lebih dari satu barang
- daftar nama, koreksi di tengah chat, dan baris Excel
- instruksi tersembunyi di dalam pesan (prompt injection)

Semua chat di sampel ini memakai tanggal pesan 2026-12-06.

Prediksi tersimpan di `data/eval/prediksi_<model>_<prompt>.csv`. Untuk sampel lain, nama sampel
ditambahkan di akhir nama file. Jika proses terputus (misalnya
karena kuota habis), jalankan lagi perintah yang sama: baris yang sudah berhasil tidak dipanggil ulang.
Skrip mencetak satu baris tabel siap tempel di bawah ini.

Definisi metrik:

- **Berhasil**: persentase panggilan yang mengembalikan `berhasil=true`.
- **Akurasi per field**: prediksi sama dengan kunci jawaban. Prediksi `null` untuk jawaban `null`
  dihitung benar. Nama pemesan dibandingkan tanpa membedakan huruf besar/kecil.
- **Exact match**: ketujuh field (intent dan enam field pesanan) benar dalam satu chat.
- **Halusinasi**: dari semua field yang tidak disebut di chat, berapa persen yang tetap diisi model.

## Perbandingan model

Analisis lengkap, termasuk grafik, hasil per kategori, dan penanda `field_tidak_yakin`, ada di
`notebooks/Evaluasi_Parsing.ipynb`. Notebook ini hanya membaca CSV di `data/eval/` tanpa memanggil Gemini. Library
untuk menjalankannya ada di `requirements-dev.txt`.

| Model | Prompt | Sampel | Berhasil | Intent | Tugas / Barang / Jumlah / Deadline | Exact match | Halusinasi | Latency rata-rata |
|---|---|---|---|---|---|---|---|---|
| gemini-3.5-flash-lite | v1 | 150 sintetis | 100.0% | 100.0% | 100.0% / 100.0% / 100.0% / 100.0% | 100.0% | 0.0% | 636 ms (p95 770 ms) |
| gemini-3.5-flash-lite | v1 | 30 tantangan | 100.0% | 100.0% | 100.0% / 100.0% / 100.0% / 100.0% | 100.0% | 0.0% | 686 ms (p95 947 ms) |

Dijalankan 6 Desember 2026. Di sampel tantangan, akurasi harga dan pembayaran juga 100%. Batasan:

- Sampel 150 hanya berisi pesanan baru tanpa harga dan pembayaran. Sampel tantangan menutup celah ini, tetapi jumlahnya baru 30 chat.
- Semua chat sintetis. Akurasi pada chat pelanggan asli kemungkinan lebih rendah.
- `gemini-3.5-flash` belum bisa dibandingkan karena saat pengujian server Google berulang kali mengembalikan 503/504.

## Struktur

```
app/
  main.py            FastAPI app, CORS, lifespan
  config.py          pydantic-settings
  routers/           health, parse_order
  schemas/           parse_order (HasilParsing = response_schema Gemini)
  services/          parser_service
  prompts/           parse_order_v1.txt
data/synthetic/      dataset sintetis
models/              risk_model.joblib
notebooks/  scripts/  tests/
```
