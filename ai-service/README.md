# GSP AI Service

> Layanan AI untuk **Sistem Informasi Manajemen Produksi & Pelanggan — GSP Apparel** (UMKM konveksi di Semarang).

Bagian dari monorepo `gsp-production-hub` (folder `ai-service/`). Satu layanan FastAPI ini melayani dua
fitur AI: **AI Order Parsing** (`/parse-order`) dan **model risiko keterlambatan** (`/risk-score`).
Frontend **tidak** memanggil layanan ini langsung: Backend Express memanggilnya lewat satu `AI_SERVICE_URL`
(`backend/src/lib/ai-service.ts` dan `backend/src/lib/risk-service.ts`). Kontrak lengkapnya ada di
`docs/api-contract.md` bagian 3 dan 4.

---

## 1. Masalah yang Ingin Diselesaikan

GSP Apparel menerima pesanan lewat WhatsApp Business, Instagram, dan toko offline, lalu admin mencatatnya
manual di Microsoft Excel. Dari wawancara dengan PIC UMKM, ada dua masalah yang dijawab layanan AI ini:

| # | Masalah | Dampak | Solusi AI |
|---|---|---|---|
| 1 | **Mencatat pesanan dari chat memakan waktu.** Chat pelanggan tidak terstruktur: slang WA, bahasa Jawa, angka ditulis dengan kata ("seratus lima puluh"), satuan lusin/kodi, tanggal relatif ("2 minggu lagi"), beberapa produk dalam satu pesan, dan percakapan yang bukan pesanan. | Admin menyalin ulang setiap pesan ke Excel; rawan salah ketik jumlah, tenggat, atau nama pemesan. | **AI Order Parsing**: Gemini mengubah teks chat menjadi draf pesanan terstruktur (nama, produk, jumlah, tenggat, harga satuan, status DP/Lunas) yang tinggal ditinjau admin. |
| 2 | **Sulit menentukan prioritas produksi.** Banyak pesanan masuk bersamaan, sementara kapasitas mesin bordir terbatas ± 12 pcs per proses. | Pesanan yang mepet tenggat terlambat dikerjakan dan berujung komplain pelanggan. | **Model risiko keterlambatan**: model ML memberi skor 0–100 dan level Rendah/Sedang/Tinggi untuk setiap pesanan aktif, dipakai untuk mengurutkan antrean prioritas. |

Semua data yang dipakai adalah **data sintetis** (`data/synthetic/Data_Dummy_GSP_Apparel (1).xlsx`), bukan
data pelanggan asli.

---

## 2. Sumber dan Pembuatan Data Dummy

GSP Apparel memberikan contoh pencatatan pesanan yang kami gunakan sebagai acuan untuk menentukan kolom dan kategori data, seperti jenis produk, status pengerjaan, dan status pembayaran. Karena catatan pesanan lengkap tidak tersedia, kami menggunakan 3.000 pesanan simulasi untuk analisis dan pengujian model.

Dataset yang dipakai di notebook tersimpan pada sheet **Data Dummy** di [Data_Dummy_GSP_Apparel (1).xlsx](data/synthetic/Data_Dummy_GSP_Apparel%20%281%29.xlsx). Skor risiko pada dataset dihitung dengan membandingkan sisa hari sebelum tenggat dengan perkiraan waktu yang masih dibutuhkan untuk menyelesaikan pesanan.

Untuk membuat data simulasi baru dengan format yang sama, gunakan [generator_data_pesanan_gsp.py](scripts/generator_data_pesanan_gsp.py). Skrip ini membuat contoh pesanan dengan variasi produk, jumlah barang, status pengerjaan, dan tenggat. Setelah `openpyxl` terpasang, jalankan perintah berikut dari folder utama repository.

```bash
python ai-service/scripts/generator_data_pesanan_gsp.py --jumlah 3000 --seed 42 --output ai-service/data/synthetic/Data_Dummy_GSP_Generator.xlsx
```
---

## 3. AI Order Parsing (`POST /parse-order`)

### Cara kerja

```
teks chat ──► 1. Pre-filter intent model (< 1 ms) ──► bukan pesanan? ──► kembalikan intent saja
                                │ pesanan / ragu
                                ▼
              2. Gemini 3.5 Flash-Lite + prompt few-shot v3 ──► post-processing ──► JSON pesanan
                                │ gagal (API key kosong, kuota 429, timeout, JSON rusak)
                                ▼
              3. Parser rule-based (fallback, HTTP tetap 200, sumber="rule_based")
```

- **Model:** `gemini-3.5-flash-lite`, temperature 0.1, output JSON.
- **Prompt:** `app/prompts/parse_order_v3.txt` (few-shot, 7 contoh) memuat 8 kategori produk resmi, aturan
  konversi jumlah (lusin = 12, kodi = 20, angka dalam kata), tanggal relatif terhadap `tanggal_referensi`,
  harga satuan, dan status pembayaran.
- **Retry:** error sementara Gemini (HTTP 500/502/503/504) dicoba ulang maksimal 2 kali dengan jeda 1 s dan
  2 s, masih di dalam batas `LLM_TIMEOUT_SECONDS`.
- **Post-processing:** sinonim produk → kategori resmi, tanggal → `YYYY-MM-DD`, `"45rb"` → `45000`,
  `"dp"` → `DP`, confidence di-clamp 0–1.

### Request & response

```json
// Request — tanggal_referensi opsional (default: hari ini), acuan "besok", "2 minggu lagi", dst.
{"raw_text": "kak mw psn kaos 2 lusin 45rb/pcs bwt tgl 20 maret ya, a.n hima sipil. dp dulu", "tanggal_referensi": "2026-03-02"}

// Response
{
  "intent": "pesanan_baru",                // pesanan_baru | pertanyaan_produk | keluhan | lainnya
  "nama_pelanggan": "hima sipil",
  "daftar_barang": [{"produk": "Kaos", "jumlah": 24, "satuan": "pcs", "catatan": null, "harga_satuan": 45000}],
  "deadline": "2026-03-20",
  "status_pembayaran": "DP",              // DP | Lunas | null
  "raw_text": "...",
  "confidence": 0.93,
  "sumber": "llm",                         // llm | rule_based | pre_filter
  "model": "gemini/gemini-3.5-flash-lite"
}
```

`harga_satuan` dan `status_pembayaran` hanya diisi jika **disebut pelanggan** di chat. Total, budget, dan
besaran DP ("DP 2 juta") bukan harga satuan, jadi bernilai `null`. Keduanya adalah *saran*: admin tetap
memastikan harga dan memverifikasi bukti transfer sebelum menyimpan pesanan.

### Data evaluasi

| Sampel | n | Isi |
|---|---|---|
| `sampel_evaluasi_150` | 150 | Sampel stratified (per produk × kelengkapan field) dari 3.000 chat sintetis |
| `sampel_tantangan_30` | 30 | Kasus sulit buatan tangan: slang WA, bahasa Jawa, multi-item, tanggal relatif, distraktor harga, pesan non-pesanan |
| `sampel_harga_pembayaran_20` | 20 | Kasus khusus harga satuan & DP/Lunas: total vs harga satuan, "belum bisa DP", harga pesanan lama, multi-item dengan harga berbeda |

Label ground truth hanya diisi jika nilainya **benar-benar disebut di chat**. Jika model mengisi field yang
tidak disebut, itu dihitung sebagai **halusinasi**.

### Hasil evaluasi — Gemini 3.5 Flash-Lite (prompt v3)

Hasil run 2026-12-09 (`data/eval/ringkasan_evaluasi.csv`). *Exact match* = intent, nama, produk, jumlah,
dan deadline semuanya benar dalam satu pesan. *Error* = panggilan Gemini gagal dan dihitung salah.

| Sampel | n | Exact match | Intent | Nama | Produk | Jumlah | Deadline | Harga satuan | Status bayar | Error | Latency p50 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| sampel_evaluasi_150 | 150 | _menunggu run_ | | | | | | | | | |
| sampel_tantangan_30 | 30 | 1.000 | 1.000 | 1.000 | 1.000 | 1.000 | 1.000 | 1.000 | 1.000 | 0% | ~3,0 s |
| sampel_harga_pembayaran_20 | 20 | 0.950 | 0.950 | 0.950 | 0.950 | 0.950 | 0.950 | 0.950 | 0.950 | 5% | ~1,2 s |

Catatan:
- **Halusinasi harga dan status pembayaran: 0** di seluruh sampel. Model tidak mengarang harga atau
  status bayar yang tidak disebut pelanggan.
- Satu kegagalan di `sampel_harga_pembayaran_20` (H20) adalah HTTP 503 dari server Google (model sedang
  penuh), bukan salah ekstraksi. Dari 19 jawaban Gemini, harga dan status pembayaran benar semua, termasuk
  "total 4 juta, DP 2 juta" (harga `null`), "belum bisa DP" (status `null`), harga pesanan lama, dan
  multi-item dengan harga berbeda. Retry otomatis untuk 503 ditambahkan setelah run ini.
- Prompt sebelumnya (v2) tidak meminta harga dan status pembayaran: akurasi kedua field itu hanya 35% / 30%
  di `sampel_harga_pembayaran_20`. Prompt v3 menaikkannya ke 95%.
- **Fallback rule-based** (dipakai saat Gemini tidak tersedia) mencapai 100% di ketiga sampel. Angka ini
  terlalu optimistis: chat sintetis dibangkitkan dari template, dan sebagian pola rule-based disempurnakan
  memakai kasus tantangan yang sama. Untuk chat pelanggan sungguhan, hasil rule-based tetap ditandai
  "perlu dicek admin" (`confidence ≤ 0.7`).

---

## 4. Model Risiko Keterlambatan (`POST /risk-score`)

### Rumusan masalah ML

| Item | Keterangan |
|---|---|
| Tugas | Klasifikasi biner: apakah pesanan aktif **berisiko tinggi terlambat**? Probabilitasnya dipakai sebagai skor risiko. |
| Data | 3.000 pesanan sintetis (sheet *Data Dummy*). Pesanan berstatus Selesai (839) tidak dipakai melatih model karena risikonya selalu 0, sehingga tersisa **2.161 pesanan aktif**. |
| Target | `is_high_risk` = Kategori Risiko **Tinggi** (Risk Score ≥ 67). Proporsi positif 36,7%. |
| Fitur (6) | `Barang`, `Progres` (kategorikal, one-hot) · `Jumlah`, `Estimasi Sisa Pengerjaan (Hari)`, `Sisa Hari Deadline`, `Selisih Waktu Pengerjaan` (numerik) |
| Split | **Time-based**: pesanan lama untuk training (1.718 baris, s.d. 2026-10-14) dan pesanan baru untuk testing (443 baris, mulai 2026-10-15). Meniru pemakaian nyata: model dilatih pada masa lalu, lalu menilai pesanan baru. |
| Metrik utama | **Recall kelas Tinggi**: melewatkan pesanan yang akan terlambat lebih merugikan daripada salah alarm. Didukung Precision, F1, PR-AUC, ROC-AUC. |

Fitur turunan dibuat di notebook: `Sisa Hari Deadline` = Deadline − Waktu Penilaian, dan
`Selisih Waktu Pengerjaan` = Sisa Hari Deadline − Estimasi Sisa Pengerjaan (negatif berarti waktu tidak cukup).

### Perbandingan model (test set, threshold 0,50)

| Model | Recall (Tinggi) | Precision (Tinggi) | F1 | PR-AUC | ROC-AUC | TP | FP | FN | TN |
|---|---|---|---|---|---|---|---|---|---|
| Baseline rule-based (heuristik selisih waktu) | **1.0000** | 0.9069 | 0.9512 | 0.9811 | 0.9901 | 185 | 19 | 0 | 239 |
| Logistic Regression | 0.9838 | 0.9891 | 0.9864 | 0.9996 | 0.9997 | 182 | 2 | 3 | 256 |
| **Random Forest** ✅ dipilih | 0.9946 | **0.9946** | **0.9946** | **0.9999** | **0.9999** | 184 | 1 | 1 | 257 |
| Gradient Boosting | 0.9892 | 1.0000 | 0.9946 | 0.9999 | 0.9999 | 183 | 0 | 2 | 258 |

**Random Forest** dipilih karena F1 dan PR-AUC tertinggi dengan recall hampir sempurna (hanya 1 pesanan
berisiko tinggi terlewat). Dibanding baseline, alarm palsu turun dari 19 menjadi 1. Baseline punya recall 100%,
tetapi menandai 19 pesanan aman sebagai berisiko tinggi, sehingga antrean prioritas menjadi kurang tajam.

### Pemetaan skor ke level risiko

Probabilitas Random Forest dipetakan ke tiga level: **Rendah < 0,40 ≤ Sedang < 0,70 ≤ Tinggi**. Backend
mengubahnya menjadi skor 0–100 (`round(prob × 100)`).

| Threshold | Recall (Tinggi) | Precision (Tinggi) | F1 |
|---|---|---|---|
| 0,30 | 1.0000 | 0.9686 | 0.9840 |
| 0,40 | 1.0000 | 0.9788 | 0.9893 |
| 0,50 | 0.9946 | 0.9946 | 0.9946 |
| 0,60 | 0.9676 | 1.0000 | 0.9835 |
| 0,70 | 0.8919 | 1.0000 | 0.9429 |

Ambang **0,40** untuk "Sedang" menangkap **semua** pesanan berisiko tinggi (recall 100%) sebagai minimal
Sedang. Ambang **0,70** untuk "Tinggi" hanya menandai pesanan yang hampir pasti terlambat (precision 100%).

### Fitur paling berpengaruh (Random Forest)

| Fitur | Importance |
|---|---|
| Selisih Waktu Pengerjaan | 0.552 |
| Sisa Hari Deadline | 0.394 |
| Estimasi Sisa Pengerjaan (Hari) | 0.025 |
| Jumlah | 0.009 |

Catatan penting: label "Tinggi" di data sintetis dihitung dari rumus Excel yang memakai sisa hari deadline
dan estimasi sisa pengerjaan, yaitu fitur yang sama dengan input model. Itu sebabnya semua model mencapai
skor nyaris sempurna, dan dua fitur waktu mendominasi importance. Pada data produksi nyata (keterlambatan
aktual, bukan rumus) akurasinya perlu divalidasi ulang.

### Request & response

```json
// Request — kirim sisa_hari_deadline ATAU deadline (+ opsional waktu_penilaian)
{"barang": "Jaket Angkatan", "jumlah": 120, "progres": "Diterima", "estimasi_sisa_pengerjaan": 10, "sisa_hari_deadline": 5}

// Response
{
  "risk_score": 0.8786,
  "level": "Tinggi",
  "alasan": "Deadline tinggal 5 hari untuk 120 Jaket Angkatan, sedangkan estimasi sisa pengerjaan 10 hari (kekurangan 5 hari; status: Diterima).",
  "model_version": "1.0.0",
  "thresholds": {"sedang": 0.4, "tinggi": 0.7},
  "features_used": {"...": "..."}
}
```

- Pesanan berstatus `Selesai` selalu mendapat skor 0 (aturan deterministik, tanpa model).
- Artefak `models/risk_model.joblib` berisi pipeline (preprocessing + Random Forest), daftar fitur, threshold,
  metrik, dan info split. Dilatih dengan scikit-learn **1.9.0**; pakai versi yang sama
  (`requirements.txt`) agar artefak termuat tanpa peringatan.
- Di backend, hasil disimpan ke tabel `risk_assessments` dengan `modelVersion: "ai-risk-model-v1.0.0"`. Jika
  ai-service tidak dapat diakses, backend memakai rumus baseline lokal (`ds-baseline-v1`) dan menampilkan
  pemberitahuan.

Notebook lengkap (data assessment, EDA, feature engineering, training, evaluasi, export):
`notebooks/Model_Risiko.ipynb`.

---

## 5. Endpoint API

| Endpoint | Metode | Deskripsi |
|---|---|---|
| `/parse-order` | POST | Parsing pesan WhatsApp / teks Excel → JSON pesanan terstruktur + intent (Gemini + fallback rule-based) |
| `/risk-score` | POST | Prediksi risiko keterlambatan pesanan (Random Forest, `models/risk_model.joblib`) |
| `/classify-intent` | POST | Klasifikasi intent lokal 4 kelas (`models/intent_model.joblib`, < 1 ms) |
| `/health` | GET | Status layanan: Gemini terkonfigurasi, versi prompt, intent model & model risiko termuat |
| `/docs` | GET | Swagger UI |

## 6. Struktur Folder

```
ai-service/
├── app/
│   ├── main.py                      # FastAPI entry-point & lifespan (memuat model saat startup)
│   ├── config.py                    # Pydantic Settings (env vars)
│   ├── prompts/
│   │   ├── parse_order_v1.txt       # Zero-shot (baseline)
│   │   ├── parse_order_v2.txt       # Few-shot + tanggal acuan
│   │   └── parse_order_v3.txt       # v2 + harga satuan & status pembayaran (default)
│   ├── routers/                     # health, intent, parse_order, risk_score
│   ├── schemas/                     # HasilParsing, Barang, intent, risiko
│   ├── services/
│   │   ├── parser_service.py        # Pre-filter → Gemini (retry) → rule-based
│   │   ├── intent_service.py        # Inferensi models/intent_model.joblib
│   │   └── risk_service.py          # Inferensi models/risk_model.joblib
│   └── utils/
│       ├── order_extractor.py       # Parser rule-based & normalisasi output LLM
│       └── text_normalizer.py       # Normalizer slang WA / Jawa-Semarang
├── models/                          # intent_model.joblib, risk_model.joblib
├── data/
│   ├── synthetic/
│   │   ├── Data_Dummy_GSP_Apparel (1).xlsx   # Sheet Data Dummy (pesanan) & Data Parsing (chat)
│   │   ├── gsp_chat_parsing_input.jsonl
│   │   ├── ground_truth_parsing.csv          # 3.000 label parsing
│   │   ├── sampel_evaluasi_150.csv
│   │   ├── sampel_tantangan_30.csv
│   │   └── sampel_harga_pembayaran_20.csv
│   └── eval/                        # Prediksi per run + ringkasan_evaluasi.csv
├── notebooks/                       # Chat_Parsing, Intent_Classification, Model_Risiko
├── scripts/
│   ├── build_ground_truth.py        # Bangun ground truth & sampel evaluasi parsing
│   ├── build_intent_dataset.py
│   └── evaluate_parsing.py          # Benchmark akurasi & latency parsing
├── docs/Data_Dictionary.md
├── tests/                           # Pytest suite (LLM selalu di-mock)
└── Dockerfile · Procfile · requirements.txt · .env.example
```

## 7. Menjalankan

```powershell
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
copy .env.example .env              # isi GEMINI_API_KEY
.venv\Scripts\python -m uvicorn app.main:app --reload --port 8000
```

Buka Swagger UI di `http://localhost:8000/docs`. Di backend, isi `AI_SERVICE_URL="http://localhost:8000"`.

> Buat `.venv` langsung di folder ini. Venv yang disalin dari folder lain tetap menunjuk ke Python folder
> asalnya, sehingga paket yang dipasang di sini tidak dipakai server.

### Konfigurasi `.env`

| Variabel | Default | Keterangan |
|---|---|---|
| `GEMINI_API_KEY` | _(kosong)_ | API key Google Gemini. Tanpa key, `/parse-order` memakai parser rule-based |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Nama model Gemini |
| `LLM_TEMPERATURE` | `0.1` | Temperature LLM (rendah = output lebih konsisten) |
| `LLM_TIMEOUT_SECONDS` | `20` | Batas waktu total panggilan Gemini (termasuk retry) sebelum pindah ke fallback |
| `LLM_MAX_RETRIES` | `2` | Retry untuk error sementara Gemini (HTTP 5xx) |
| `LLM_RETRY_BACKOFF_SECONDS` | `1` | Jeda retry pertama (berikutnya ×2) |
| `PARSER_PROMPT_VERSION` | `v3` | Prompt di `app/prompts/parse_order_<versi>.txt` |
| `APP_ENV` | `development` | `development` / `staging` / `production` |
| `LOG_LEVEL` | `INFO` | Level logging |
| `PORT` | `8000` | Port server |
| `ALLOWED_ORIGINS` | `http://localhost:3000` | Origin CORS, pisahkan dengan koma |

### Testing

```powershell
.venv\Scripts\python -m pytest
```

Semua panggilan Gemini di test di-mock, jadi tidak butuh API key dan tidak memakai kuota.

### Mengulang evaluasi parsing

```powershell
# 1. Bangun ground truth dari Data Dummy (sheet Data Dummy <-> Data Parsing via id_chat)
.venv\Scripts\python scripts\build_ground_truth.py

# 2. Evaluasi Gemini 3.5 Flash-Lite (butuh GEMINI_API_KEY); uji coba dulu dengan --limit 10
.venv\Scripts\python scripts\evaluate_parsing.py --provider gemini --delay 4.5
.venv\Scripts\python scripts\evaluate_parsing.py --provider gemini --sample sampel_tantangan_30 --delay 4.5
.venv\Scripts\python scripts\evaluate_parsing.py --provider gemini --sample sampel_harga_pembayaran_20 --delay 4.5

# 3. Fallback rule-based (tanpa API key)
.venv\Scripts\python scripts\evaluate_parsing.py --provider rule
```

> Free tier Gemini dibatasi **15 request/menit**. Jalankan berurutan dengan `--delay 4.5` agar tidak terkena
> HTTP 429. Di Windows, set `PYTHONIOENCODING=utf-8` bila terminal gagal mencetak simbol ✓.
