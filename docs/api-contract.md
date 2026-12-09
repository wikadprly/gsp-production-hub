# Kontrak API & Format Data — GSP Apparel Production Hub

Dokumen ini menjadi kesepakatan kontrak antarmuka (API Contract) antara:
1. **Tim Full-Stack Web** (Frontend Vite + Axios <-> Backend Express `/api/v1`)
2. **Tim Gen AI Engineer** (Backend Express <-> Layanan FastAPI Gen AI)
3. **Tim Data Science Specialist** (Backend Express <-> Layanan FastAPI Data Science)

> Spesifikasi mesin juga tersedia secara live pada endpoint `GET /api/v1/docs` (OpenAPI 3.0 JSON).

---

## 1. Konvensi Umum Express REST API (`/api/v1`)

- **Base URL lokal:** `http://localhost:4000/api/v1`
- **Content-Type:** `application/json`
- **Autentikasi:** `httpOnly` cookie (`gsp_session`) **dan/atau** header `Authorization: Bearer <token>` (mendukung deployment cross-origin Netlify/Cloudflare Pages <-> Render).
- **Validasi Input:** Seluruh body dan query divalidasi di Backend menggunakan **Joi**.
- **Format Error Standar:**
  ```json
  {
    "success": false,
    "error": "Pesan kesalahan yang jelas dalam Bahasa Indonesia.",
    "code": "VALIDATION_ERROR | UNAUTHORIZED | NOT_FOUND | AI_SERVICE_UNAVAILABLE | DS_SERVICE_UNAVAILABLE | DATABASE_UNAVAILABLE | INTERNAL_SERVER_ERROR",
    "details": [{ "path": "quantity", "message": "Jumlah minimal 1 pcs." }]
  }
  ```

---

## 2. Kontrak Frontend <-> Express Backend

### 2.1 Health & Docs
| Method | Endpoint | Deskripsi |
|---|---|---|
| `GET` | `/api/v1/health` | Status backend, koneksi PostgreSQL, serta konfigurasi layanan Gen AI & DS |
| `GET` | `/api/v1/docs` | Spesifikasi OpenAPI 3.0 JSON |

### 2.2 Autentikasi Admin
| Method | Endpoint | Request Body (Joi) | Response `200` |
|---|---|---|---|
| `POST` | `/api/v1/auth/login` | `{ "email": "admin@gspapparel.id", "password": "..." }` | `{ "success": true, "user": { id, name, email, role }, "token": "..." }` |
| `POST` | `/api/v1/auth/logout` | — | `{ "success": true, "ok": true }` |
| `GET` | `/api/v1/auth/me` | — | `{ "success": true, "user": { ... } \| null }` |

### 2.3 Master Produk, Dashboard, & Antrean Prioritas
| Method | Endpoint | Query (Joi) | Response `200` |
|---|---|---|---|
| `GET` | `/api/v1/products` | — | `{ "success": true, "items": ProductItem[] }` |
| `GET` | `/api/v1/dashboard` | — | `{ stats, priorityOrders, intentSummary, dsInsights }` |
| `GET` | `/api/v1/queue` | `limit` (5–100, default 40) | `{ items, summary, recommendations }` |

### 2.4 Manajemen Pesanan (CRUD + Status + Rincian + Evaluasi Risiko)
| Method | Endpoint | Payload / Query | Response |
|---|---|---|---|
| `GET` | `/api/v1/orders` | `q`, `status`, `deadline`, `sort`, `page`, `pageSize` | `200 { items, total, page, pageSize, totalPages }` |
| `POST` | `/api/v1/orders` | `{ customer, product, quantity, received, deadline, unitPrice?, paymentStatus?, design?, notes?, aiParseLogId?, details? }` | `201 { success, order, riskService }` |
| `GET` | `/api/v1/orders/:id` | Path `id` = `orderCode` (mis. `GSP-0001`) atau cuid | `200 { success, order }` (termasuk `details`, `history`, `riskHistory`) |
| `PATCH` | `/api/v1/orders/:id` | `{ paymentStatus?, remaining?, unitPrice?, design?, notes? }` | `200 { success, order }` |
| `DELETE` | `/api/v1/orders/:id` | — | `200 { success, ok: true, id }` |
| `PATCH` | `/api/v1/orders/:id/status` | `{ status: "Pengajuan"\|"Diterima"\|"Produksi"\|"Selesai"\|"Dikirim", note? }` | `200 { success, order, riskService }` |
| `PUT` | `/api/v1/orders/:id/items` | `{ details: DetailRow[] }` (tiap baris membawa `completed`; sisa qty dihitung ulang dari item selesai) | `200 { success, order }` |
| `POST` | `/api/v1/orders/:id/risk/reassess` | — | `200 { success, order, riskService }` |

**Bentuk `DetailRow` & Progres:**
```json
{
  "name": "Lia Prameswari",
  "size": "M",
  "sleeve": "Pendek",
  "nameTag": "LIA",
  "logo": "Dada kiri",
  "extra": "",
  "notes": "",
  "uncertain": false,
  "completed": false,
  "completedAt": null
}
```
- `completed` / `completedAt` menandai item (per orang) sudah selesai; dipakai untuk menghitung `order.completedCount` dan `order.remaining`.
- Saat status pesanan diubah ke `Selesai`/`Dikirim`, seluruh item otomatis ditandai selesai dan `remaining = 0`.
- Untuk pesanan tanpa rincian item, `remaining` tetap mengikuti estimasi berbasis status (Data Science).

### 2.5 Layanan Gen AI (Hanya Melalui Backend!)
| Method | Endpoint | Payload / Query | Response |
|---|---|---|---|
| `POST` | `/api/v1/ai/parse` | `{ text: string (min 5), sourceChannel?: "WHATSAPP"\|"INSTAGRAM"\|"OFFLINE"\|"EXCEL" }` | `200 AiParseResponse` (otomatis menyimpan catatan ke tabel `ai_parse_logs`) |
| `POST` | `/api/v1/ai/parse-names` | `{ text: string (min 3) }` | `200 { success: true, rows: DetailRow[] }` |
| `GET` | `/api/v1/ai/logs` | `intent?`, `status?`, `page`, `pageSize` | `200 { success: true, items: AiLogItem[], total, page, pageSize, totalPages }` |
| `GET` | `/api/v1/ai/logs/:id` | Path `id` | `200 { success: true, log: AiLogItem }` |

---

## 3. Kontrak Backend Express <-> Tim Gen AI (`ai-service` FastAPI)

Konfigurasi env di backend:
- `AI_SERVICE_URL=http://localhost:8000` (atau `https://<ai-service-host>`)
- `AI_SERVICE_TIMEOUT_MS=25000` (harus lebih besar dari `GEMINI_TIMEOUT_MS` minimum `10000` ms di `ai-service`)

### `GET {AI_SERVICE_URL}/health`
Dipanggil oleh `GET /api/v1/health` backend untuk memantau status layanan AI serta kesiapan `GEMINI_API_KEY`.

### `POST {AI_SERVICE_URL}/parse-order`
**Request (dikirim oleh Backend via Axios):**
```json
{
  "teks": "Sore kak, mau pesan kaus 3 lusin atas nama HMJ Manajemen, deadline 20 Desember. DP dulu ya.",
  "sumber": "whatsapp",
  "tanggal_pesan": "2026-12-05"
}
```
- `teks`: 3–5.000 karakter.
- `sumber`: `"whatsapp"` (default untuk WhatsApp/Instagram/Offline) atau `"excel"` (untuk `sourceChannel: "EXCEL"`).
- `tanggal_pesan`: format ISO `YYYY-MM-DD`, dipakai `ai-service` untuk menghitung tenggat relatif.

**Response `200 OK` (saat berhasil):**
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
  "model_ai": "gemini-3.5-flash-lite",
  "versi_prompt": "v1",
  "latency_ms": 1240,
  "pesan_error": null
}
```

**Response `200 OK` (saat Gemini gagal di `ai-service`):**
```json
{
  "berhasil": false,
  "data": null,
  "model_ai": "gemini-3.5-flash-lite",
  "versi_prompt": "v1",
  "latency_ms": 512,
  "pesan_error": "GEMINI_API_KEY belum dikonfigurasi di ai-service."
}
```

**Pemetaan Enum & Field di Backend Express:**
- `intent`:
  - `"pesanan_baru"` -> `PEMESANAN` (`"Pemesanan"`)
  - `"pertanyaan_produk"` -> `TANYA_PRODUK` (`"Tanya Produk"`)
  - `"keluhan"` -> `KELUHAN` (`"Keluhan"`)
  - `"lainnya"` -> `LAINNYA` (`"Lainnya"`)
- `barang`: salah satu dari 8 produk master (`Kemeja PDH Organisasi`, `Jaket Angkatan`, `Vest`, `Kaos`, `Lanyard`, `ID Card`, `Plakat`, `Pin`) atau `null`.
- `tugas` -> `extracted.customer`, `barang` -> `extracted.product`, `jumlah` -> `extracted.quantity`, `deadline` -> `extracted.deadline`, `harga` -> `extracted.unitPrice`, `pembayaran` -> `extracted.paymentStatus`, `catatan` -> `extracted.notes`.
- `field_tidak_yakin` dipetakan ke label kolom Bahasa Indonesia di `uncertainFields`.

**Penanganan Kegagalan (Tanpa Fallback Lokal / Dummy):**
- Jika `AI_SERVICE_URL` belum dikonfigurasi, `ai-service` tidak terjangkau/timeout, atau `berhasil=false`: Backend **tidak** memakai parser lokal/dummy, melainkan mencatat log berstatus `FAILED` (beserta `modelName` dan `errorMessage`) di tabel `ai_parse_logs` dan mengembalikan `503 AI_SERVICE_UNAVAILABLE` dengan pesan yang jelas ke Frontend.

---

## 4. Kontrak Backend Express <-> Tim Data Science (FastAPI)

Konfigurasi env di backend: `DS_SERVICE_URL=https://<ds-service-host>`

### `POST {DS_SERVICE_URL}/risk-score`
**Request (dikirim oleh Backend via Axios, timeout 5000ms):**
```json
{
  "status": "PRODUKSI",
  "quantity": 60,
  "remaining_qty": 48,
  "deadline": "2026-12-12",
  "estimated_duration_days": 11,
  "estimated_remaining_days": 7,
  "requires_embroidery": true,
  "embroidery_batch_size": 12
}
```

**Response `200 OK`:**
```json
{
  "score": 82,
  "category": "TINGGI",
  "reason": "Tenggat 4 hari lagi, sisa 48 pcs (4 proses bordir @12 pcs), estimasi sisa 7 hari.",
  "model_version": "rf-delay-risk-v1.0"
}
```

**Ketentuan Nilai:**
- `score`: integer `0`–`100`
- `category`: `"RENDAH"` (`0–33`), `"SEDANG"` (`34–66`), `"TINGGI"` (`67–100`)
- Setiap hasil penilaian disimpan ke tabel `risk_assessments` (beserta snapshot fitur & versi model) dan ditampilkan pada Dashboard, Antrean Prioritas, serta Detail Pesanan.
