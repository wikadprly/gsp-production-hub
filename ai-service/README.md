# GSP AI Service

> Layanan AI untuk **Sistem Informasi Manajemen Produksi & Pelanggan — GSP Apparel** (UMKM konveksi di Semarang).

Bagian dari monorepo `gsp-production-hub` (folder `ai-service/`). Frontend **tidak** memanggil layanan ini
langsung: Backend Express memanggilnya lewat `backend/src/lib/ai-service.ts` (`AI_SERVICE_URL`), lalu
meneruskan hasilnya di `POST /api/v1/ai/parse`. Kontrak lengkapnya ada di `docs/api-contract.md` bagian 3.

## Endpoint API (FastAPI)

| Endpoint | Metode | Deskripsi |
|---|---|---|
| `/parse-order` | POST | Parsing pesan WhatsApp / teks Excel → JSON terstruktur + klasifikasi intent (LLM + fallback rule-based) |
| `/classify-intent` | POST | Klasifikasi intent lokal 4 kelas (`models/intent_model.joblib`, < 1 ms) |
| `/risk-score` | POST | Prediksi risiko keterlambatan pesanan (`scikit-learn`) |
| `/health` | GET | Health-check / liveness probe |
| `/docs` | GET | Swagger UI |

## Struktur Folder

```
ai-service/
├── app/
│   ├── main.py                      # FastAPI entry-point & lifespan
│   ├── config.py                    # Pydantic Settings (env vars)
│   ├── prompts/
│   │   ├── parse_order_v1.txt       # System prompt zero-shot (baseline)
│   │   ├── parse_order_v2.txt       # System prompt few-shot + tanggal acuan
│   │   └── parse_order_v3.txt       # v2 + harga satuan & status pembayaran (default)
│   ├── routers/                     # health, intent, parse_order, risk_score
│   ├── schemas/                     # HasilParsing, Barang, intent, risiko
│   ├── services/
│   │   ├── parser_service.py        # Pre-filter → Gemini → rule-based
│   │   ├── intent_service.py        # Inferensi models/intent_model.joblib
│   │   └── risk_service.py          # Inferensi models/risk_model.joblib
│   └── utils/
│       ├── order_extractor.py       # Parser rule-based & normalisasi output LLM
│       └── text_normalizer.py       # Normalizer slang WA / Jawa-Semarang
├── models/                          # intent_model.joblib, risk_model.joblib
├── data/
│   ├── synthetic/
│   │   ├── Data_Dummy_GSP_Apparel (1).xlsx
│   │   ├── gsp_chat_parsing_input.jsonl
│   │   ├── ground_truth_parsing.csv     # 3.000 label parsing (hasil build_ground_truth.py)
│   │   ├── sampel_evaluasi_150.csv      # 150 sampel stratified untuk benchmark LLM
│   │   ├── sampel_tantangan_30.csv      # 30 kasus sulit buatan tangan
│   │   └── sampel_harga_pembayaran_20.csv # 20 kasus khusus harga satuan & DP/Lunas
│   └── eval/                        # Prediksi per model + ringkasan_evaluasi.csv
├── notebooks/                       # Chat_Parsing, Intent_Classification, Model_Risiko
├── scripts/
│   ├── build_ground_truth.py        # Bangun ground truth & sampel evaluasi
│   ├── build_intent_dataset.py
│   └── evaluate_parsing.py          # Benchmark akurasi & latency per model / prompt
├── docs/Data_Dictionary.md
├── tests/                           # Pytest suite (LLM selalu di-mock)
├── Dockerfile · Procfile · requirements.txt · .env.example
```

## Quick Start

```bash
python -m venv venv
venv\Scripts\activate               # Linux/Mac: source venv/bin/activate
pip install -r requirements.txt
copy .env.example .env              # isi GEMINI_API_KEY
uvicorn app.main:app --reload
```

Buka Swagger UI di `http://localhost:8000/docs`.

### Konfigurasi `.env`

| Variabel | Default | Keterangan |
|---|---|---|
| `GEMINI_API_KEY` | _(kosong)_ | API key Google Gemini |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Nama model Gemini |
| `LLM_TEMPERATURE` | `0.1` | Temperature LLM (rendah = output lebih konsisten) |
| `LLM_TIMEOUT_SECONDS` | `20` | Batas waktu satu panggilan LLM sebelum pindah ke fallback |
| `PARSER_PROMPT_VERSION` | `v3` | Prompt di `app/prompts/parse_order_<versi>.txt` (`v1` zero-shot, `v2` few-shot, `v3` few-shot + harga & status pembayaran) |
| `APP_ENV` | `development` | `development` / `staging` / `production` |
| `LOG_LEVEL` | `INFO` | Level logging |
| `PORT` | `8000` | Port server |
| `ALLOWED_ORIGINS` | `http://localhost:3000` | Origin CORS, pisahkan dengan koma. Tambahkan origin backend & frontend saat deploy |

> Tanpa API key sama sekali, service tetap berjalan: `/parse-order` memakai parser
> rule-based (`sumber: "rule_based"`). Cek provider yang aktif di `GET /health` (field `llm_configured`).

## Testing

```bash
pytest
```

Semua panggilan LLM di test di-mock, jadi tidak butuh API key dan tidak memakai kuota.

## AI Order Parsing (`POST /parse-order`)

### Request & response

```json
// Request — tanggal_referensi opsional (default: hari ini), acuan "besok", "2 minggu lagi", dst.
{"raw_text": "kak mw psn kaos 2 lusin 45rb/pcs bwt tgl 20 maret ya, a.n hima sipil. dp dulu", "tanggal_referensi": "2026-03-02"}

// Response
{
  "intent": "pesanan_baru",
  "nama_pelanggan": "hima sipil",
  "daftar_barang": [{"produk": "Kaos", "jumlah": 24, "satuan": "pcs", "catatan": null, "harga_satuan": 45000}],
  "deadline": "2026-03-20",
  "status_pembayaran": "DP",              // DP | Lunas | null
  "raw_text": "...",
  "confidence": 0.93,
  "sumber": "llm",                       // llm | rule_based | pre_filter
  "model": "gemini/gemini-3.5-flash-lite"
}
```

`produk` selalu salah satu dari 8 kategori resmi (`Kaos`, `Kemeja PDH Organisasi`, `Jaket Angkatan`,
`ID Card`, `Lanyard`, `Vest`, `Pin`, `Plakat`) atau `null`; `deadline` selalu `YYYY-MM-DD` atau `null`.

`harga_satuan` (Rupiah per pcs) dan `status_pembayaran` hanya diisi jika **disebut pelanggan** di chat.
Total, budget, dan besaran DP ("DP 2 juta") bukan harga satuan → `null`. Kedua field ini adalah
*saran*: admin tetap memastikan harga dan memverifikasi bukti transfer sebelum menyimpan pesanan.

### Alur & fallback

1. **Pre-filter** `intent_service` (< 1 ms). Pesan non-pesanan yang jelas → langsung dikembalikan
   (`sumber: "pre_filter"`), tanpa memanggil LLM.
2. **Gemini** (`GEMINI_MODEL`) dengan prompt `app/prompts/parse_order_<PARSER_PROMPT_VERSION>.txt`.
3. **Rule-based** (`app/utils/order_extractor.py`) bila API key kosong, timeout
   (`LLM_TIMEOUT_SECONDS`), kuota habis (429), atau JSON tidak valid. Respons tetap **HTTP 200**
   dengan `sumber: "rule_based"` dan `confidence ≤ 0.7`. Frontend sebaiknya menandai hasil ini
   untuk dicek admin.

Semua output LLM dinormalisasi: sinonim produk → kategori resmi, tanggal → ISO, `"180"` → `180`,
`biji` → `buah`, `"45rb"` → `45000`, `"dp"` → `DP`, confidence di-clamp ke 0–1.

### Ground truth & benchmark

```bash
# 1. Bangun label dari Data Dummy (sheet Data Dummy ↔ Data Parsing via id_chat)
python scripts/build_ground_truth.py

# 2. Baseline tanpa API key
python scripts/evaluate_parsing.py --provider rule
python scripts/evaluate_parsing.py --provider rule --sample sampel_tantangan_30

# 3. Benchmark 2 kandidat model Gemini (butuh GEMINI_API_KEY), uji coba dulu dengan --limit 10
python scripts/evaluate_parsing.py --provider gemini --model gemini-3.5-flash-lite
python scripts/evaluate_parsing.py --provider gemini --model gemini-2.5-flash
python scripts/evaluate_parsing.py --provider gemini --prompt v1        # zero-shot vs few-shot
python scripts/evaluate_parsing.py --provider gemini --sample sampel_tantangan_30
python scripts/evaluate_parsing.py --provider gemini --sample sampel_harga_pembayaran_20
```

> Free tier Gemini dibatasi **15 request/menit**. Jalankan berurutan dengan jeda, mis.
> `--delay 4.5`, agar tidak terkena HTTP 429.

Field di ground truth hanya diisi jika nilainya **benar-benar disebut di chat**; jika parser mengisi
field yang tidak disebut, itu dihitung sebagai halusinasi (`halusinasi_<field>`). `lusin`/`kodi`
dinormalisasi ke pcs (×12 / ×20). Ringkasan semua run tersimpan di `data/eval/ringkasan_evaluasi.csv`.

Chat di sheet *Data Parsing* tidak pernah menyebut harga maupun pembayaran, sehingga di
`ground_truth_parsing.csv` kedua field itu selalu `null` (dipakai untuk mengukur halusinasi).
Akurasi ekstraksinya diukur di `sampel_harga_pembayaran_20.csv`.

Hasil run 2026-12-09 (`data/eval/ringkasan_evaluasi.csv`). Exact match = intent, nama, produk,
jumlah, dan deadline semuanya benar; error = panggilan Gemini gagal (503/timeout) dan dihitung salah.

**Field inti**

| Model (prompt) | Sampel | n | Exact match | Intent | Nama | Produk | Jumlah | Deadline | Error | Latency p50 |
|---|---|---|---|---|---|---|---|---|---|---|
| rule-based | sampel_evaluasi_150 | 150 | 1.000 | 1.000 | 1.000 | 1.000 | 1.000 | 1.000 | 0% | ~1 ms |
| rule-based | sampel_tantangan_30 | 30 | 0.867 | 0.933 | 0.967 | 0.900 | 0.967 | 1.000 | 0% | ~1 ms |
| rule-based | sampel_harga_pembayaran_20 | 20 | 0.850 | 0.950 | 0.900 | 0.950 | 0.950 | 1.000 | 0% | ~1 ms |
| gemini-3.5-flash-lite (v3) | sampel_evaluasi_150 | 150 | _sedang dijalankan_ | | | | | | | |
| gemini-3.5-flash-lite (v3) | sampel_tantangan_30 | 30 | _sedang dijalankan_ | | | | | | | |
| gemini-3.5-flash-lite (v3) | sampel_harga_pembayaran_20 | 20 | 0.950 | 0.950 | 0.950 | 0.950 | 0.950 | 0.950 | 5% | ~1,2 s |
| gemini-2.5-flash (v3) | — | — | _belum dijalankan_ | | | | | | | |

**Harga satuan & status pembayaran** (`sampel_harga_pembayaran_20`)

| Model (prompt) | Harga satuan | Halusinasi harga | Status pembayaran | Halusinasi status |
|---|---|---|---|---|
| rule-based | 0.950 | 1 | 1.000 | 0 |
| gemini-3.5-flash-lite (v2) | 0.350 | 0 | 0.300 | 0 |
| gemini-3.5-flash-lite (v3) | 0.950 | 0 | 0.950 | 0 |

Catatan:
- **v2 → v3**: prompt v2 tidak meminta harga & status pembayaran, sehingga field itu selalu `null`
  (akurasi 35% / 30% hanya berasal dari kasus yang memang `null`). Prompt v3 menaikkannya ke 95%.
- Satu-satunya kegagalan v3 di sampel ini (H20) adalah HTTP 503 dari server Google (model sedang
  penuh), bukan salah ekstraksi: dari 19 jawaban Gemini, harga & status pembayaran benar semua,
  termasuk kasus sulit "total 4 juta, DP 2 juta" (harga `null`), "belum bisa DP" (status `null`),
  harga pesanan lama, dan multi-item dengan harga berbeda.
- Rule-based hanya salah pada H16 (harga pesanan lama yang sekadar diceritakan dianggap harga baru).
- Rule-based sempurna pada data sintetis 150 karena kalimatnya dibangkitkan dari template. Nilai LLM
  terlihat di sampel tantangan: slang WA, bahasa Jawa, multi-item, tanggal relatif, distraktor
  harga, dan pesan non-pesanan.
- `gemini-3.5-flash` belum bisa dibandingkan: saat pengujian sebelumnya server Google berulang kali
  mengembalikan 503/504.
