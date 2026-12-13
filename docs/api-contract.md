# Kontrak API & Format Data — GSP Apparel Production Hub

Dokumen ini menjadi kesepakatan kontrak antarmuka (API Contract) antara:
1. **Tim Full-Stack Web** (Frontend Vite + Axios <-> Backend Express `/api/v1`)
2. **Tim Gen AI Engineer** (Backend Express <-> `ai-service` FastAPI: AI Order Parsing)
3. **Tim Data Science Specialist** (Backend Express <-> `ai-service` FastAPI: model risiko keterlambatan)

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
    "code": "VALIDATION_ERROR | UNAUTHORIZED | NOT_FOUND | AI_SERVICE_UNAVAILABLE | DATABASE_UNAVAILABLE | INTERNAL_SERVER_ERROR",
    "details": [{ "path": "quantity", "message": "Jumlah minimal 1 pcs." }]
  }
  ```

---

## 2. Kontrak Frontend <-> Express Backend

### 2.1 Health & Docs
| Method | Endpoint | Deskripsi |
|---|---|---|
| `GET` | `/api/v1/health` | Status backend, koneksi PostgreSQL, serta status ai-service (Gemini, intent model, model risiko) |
| `GET` | `/api/v1/docs` | Spesifikasi OpenAPI 3.0 JSON |

### 2.2 Autentikasi Admin
| Method | Endpoint | Request Body (Joi) | Response `200` |
|---|---|---|---|
| `POST` | `/api/v1/auth/login` | `{ "email": "admin@gspapparel.id", "password": "..." }` | `{ "success": true, "user": { id, name, email, role }, "token": "..." }` |
| `POST` | `/api/v1/auth/logout` | — | `{ "success": true, "ok": true }` |
| `GET` | `/api/v1/auth/me` | — | `{ "success": true, "user": { ... } \| null }` |

### 2.3 Master Produk, Customer, Dashboard, & Antrean Prioritas
| Method | Endpoint | Query / Body (Joi) | Response `200`/`201` |
|---|---|---|---|
| `GET` | `/api/v1/products` | — | `{ "success": true, "items": ProductItem[] }` |
| `GET` | `/api/v1/customers` | `q`, `sort` (`recent`\|`orders`\|`name`), `repeatOnly`, `page`, `pageSize` | `{ items: CustomerItem[], total, repeatTotal, page, pageSize, totalPages }` |
| `POST` | `/api/v1/customers` | `{ name, organization?, phone?, email?, address?, notes? }` | `201 { success, customer }` |
| `GET` | `/api/v1/customers/:id` | Path `id` = cuid atau `CUST-xxxx` | `200 { success, customer, orders: Order[] }` |
| `PATCH` | `/api/v1/customers/:id` | `{ name?, organization?, phone?, email?, address?, notes? }` | `200 { success, customer }` (sinkron ke pesanan terkait) |
| `DELETE` | `/api/v1/customers/:id` | — | `200 { success, ok: true, id }` (ditolak jika masih punya pesanan) |
| `GET` | `/api/v1/dashboard` | — | `{ stats (+ dikirimSebagian, remainingShipmentPcs, totalCustomers, repeatCustomers), priorityOrders, intentSummary, dsInsights }` |
| `GET` | `/api/v1/queue` | `limit` (5–100, default 40) | `{ items (termasuk Dikirim Sebagian), summary, recommendations }` |

### 2.4 Manajemen Pesanan (CRUD Penuh + Status + Pengiriman Bertahap + Rincian + Evaluasi Risiko)
| Method | Endpoint | Payload / Query | Response |
|---|---|---|---|
| `GET` | `/api/v1/orders` | `q`, `status`, `deadline`, `customerId`, `partialOnly`, `sort`, `page`, `pageSize` | `200 { items, total, page, pageSize, totalPages }` |
| `GET` | `/api/v1/orders/export` | `q`, `status`, `deadline`, `sort` | `200 text/csv` (termasuk `Sudah Dikirim (pcs)` & `Sisa Kirim (pcs)`) |
| `POST` | `/api/v1/orders` | `{ customerId?, customer, customerContact?, product, quantity, received, deadline, unitPrice?, paymentStatus?, allowPartialDelivery?, design?, notes?, aiParseLogId?, details? }` | `201 { success, order, riskService }` (otomatis tertaut ke Customer) |
| `GET` | `/api/v1/orders/:id` | Path `id` = `orderCode` (mis. `GSP-0001`) atau cuid | `200 { success, order }` (termasuk `details`, `shipments`, `history`, `riskHistory`) |
| `PATCH` | `/api/v1/orders/:id` | `{ customerId?, customer?, customerContact?, taskName?, product?, quantity?, received?, deadline?, estimatedDurationDays?, paymentStatus?, remaining?, unitPrice?, allowPartialDelivery?, design?, notes? }` | `200 { success, order }` (edit penuh + re-evaluasi risiko otomatis) |
| `DELETE` | `/api/v1/orders/:id` | — | `200 { success, ok: true, id }` |
| `PATCH` | `/api/v1/orders/:id/status` | `{ status: "Pengajuan"\|"Diterima"\|"Produksi"\|"Selesai"\|"Dikirim Sebagian"\|"Dikirim", note? }` | `200 { success, order, riskService }` |
| `POST` | `/api/v1/orders/:id/shipments` | `{ quantity, shippedAt?, recipientName?, courier?, trackingNumber?, notes? }` | `201 { success, order }` (mencatat tahap pengiriman bertahap & menghitung sisa kirim) |
| `DELETE` | `/api/v1/orders/:id/shipments/:shipmentId` | — | `200 { success, order }` (membatalkan tahap pengiriman & menghitung ulang status) |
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
- **Validasi ketat kuantitas & harga:** `unitPrice > 0`, `quantity > 0`, `deadline >= received`; bila rincian diisi (≥ 1 baris), jumlah baris wajib sama persis dengan `quantity` serta tiap baris wajib punya `name` dan `size`.
- **Strict State Machine:**
  - `Pengajuan -> Diterima`: pembayaran minimal `DP` atau `Lunas` dan data utama lengkap.
  - `Diterima -> Produksi`: rincian lengkap 100% (`detailsCount === quantity`) & tautan desain URL `http(s)://` valid.
  - `Produksi -> Selesai`: seluruh rincian dicentang selesai (`completedCount === quantity`).
  - `Selesai -> Dikirim Sebagian / Dikirim`: dilarang diubah manual via `PATCH /:id/status`; hanya terpicu otomatis dari `POST /:id/shipments` dengan batas `quantity <= min(remainingShipment, completedCount - shippedQty)`.
  - Membatalkan centang `completed` saat status `Selesai` (belum dikirim) otomatis menurunkan status kembali ke `Produksi` beserta entri riwayat status; pembatalan centang di bawah `shippedQty` diblokir.

### 2.5 Layanan Gen AI (Hanya Melalui Backend!)
| Method | Endpoint | Payload / Query | Response |
|---|---|---|---|
| `POST` | `/api/v1/ai/parse` | `{ text: string (min 5), sourceChannel?: "WHATSAPP"\|"INSTAGRAM"\|"OFFLINE"\|"EXCEL" }` | `200 AiParseResponse` (otomatis menyimpan catatan ke tabel `ai_parse_logs`) |
| `POST` | `/api/v1/ai/parse-names` | `{ text: string (min 3) }` | `200 { success: true, rows: DetailRow[] }` |
| `GET` | `/api/v1/ai/logs` | `intent?`, `status?`, `page`, `pageSize` | `200 { success: true, items: AiLogItem[], total, page, pageSize, totalPages }` |
| `GET` | `/api/v1/ai/logs/:id` | Path `id` | `200 { success: true, log: AiLogItem }` |
| `PATCH` | `/api/v1/ai/logs/:id/status` | `{ status: "DRAFT"\|"REVIEWED"\|"REJECTED" }` | `200 { success: true, log: AiLogItem }` (ditolak bila log sudah `SAVED`) |
| `DELETE` | `/api/v1/ai/logs/:id` | Path `id` | `200 { success: true, ok: true, id }` (pesanan terkait tidak ikut terhapus) |
| `POST` | `/api/v1/ai/reports/generate` | `{ periodPreset: "7d"\|"30d"\|"month"\|"custom", dateFrom?, dateTo?, focusPrompt? }` | `201 { success: true, report: AiReportItem }` |
| `GET` | `/api/v1/ai/reports` | — | `200 { success: true, items: AiReportItem[], total }` |
| `DELETE` | `/api/v1/ai/reports/:id` | Path `id` | `200 { success: true, ok: true, id }` |
| `GET` | `/api/v1/ai/knowledge` | `q?`, `category?`, `limit?` | `200 { success: true, query, vectorStatus, items: KnowledgeDocumentItem[] }` |
| `POST` | `/api/v1/ai/knowledge` | `{ title, category, content }` | `201 { success: true, document }` (otomatis diindeks vector) |
| `DELETE` | `/api/v1/ai/knowledge/:id` | Path `id` | `200 { success: true, ok: true, id }` |

### 2.6 Integrasi WhatsApp Business Cloud API (Meta) & AI Chatbot
| Method | Endpoint | Payload / Query | Response |
|---|---|---|---|
| `GET` | `/api/v1/whatsapp/webhook` | `hub.mode`, `hub.verify_token`, `hub.challenge` | `200 <challenge>` (verifikasi webhook Meta WhatsApp Cloud API) |
| `POST` | `/api/v1/whatsapp/webhook` | Payload webhook Meta + `X-Hub-Signature-256` | `200 { success: true, processedCount }` (balas otomatis AI langsung ke WhatsApp Business customer) |
| `GET` | `/api/v1/whatsapp/status` | — | `200 { connected, cloudApiConfigured, autoReplyEnabled, webhookPath, config, stats }` |
| `PUT` | `/api/v1/whatsapp/config` | `{ phoneNumberId?, businessAccountId?, accessToken?, verifyToken?, appSecret?, autoReplyEnabled? }` | `200 { success: true, cloudApiConfigured, autoReplyEnabled, config }` |
| `POST` | `/api/v1/whatsapp/test-connection` | — | `200 { verifiedName, displayPhoneNumber, qualityRating, lastVerifiedAt }` (uji langsung ke Meta Graph API) |
| `POST` | `/api/v1/whatsapp/test-send` | `{ phoneNumber, text? }` | `201 { success: true, message }` (kirim pesan uji nyata ke WhatsApp via Meta Cloud API) |
| `GET` | `/api/v1/whatsapp/messages` | `phoneNumber?`, `customerId?`, `filter` (`all`\|`handoff`\|`order`\|`complaint`), `limit?` | `200 { success: true, items: WhatsappMessageItem[], total }` |
| `POST` | `/api/v1/whatsapp/reply` | `{ phoneNumber, customerId?, orderId?, text }` | `201 { success: true, message }` (kirim balasan admin nyata ke WhatsApp customer) |

---

## 3. Kontrak Backend Express <-> Tim Gen AI (`ai-service` FastAPI)

Konfigurasi env di backend:
- `AI_SERVICE_URL=http://localhost:8000` (atau `https://<ai-service-host>`)
- `AI_SERVICE_TIMEOUT_MS=25000` (harus lebih besar dari `LLM_TIMEOUT_SECONDS` di `ai-service`, default 20 detik)

### `GET {AI_SERVICE_URL}/health`
Dipanggil oleh `GET /api/v1/health` backend (field `dependencies.genAiService`).
```json
{
  "status": "ok",
  "intent_model_loaded": true,
  "intent_model_version": "1.1.0",
  "llm_configured": true,
  "llm_model": "gemini-3.5-flash-lite",
  "parser_prompt_version": "v3"
}
```
- `llm_configured=false` -> backend melaporkan `status: "degraded"` (parsing tetap jalan memakai rule-based).
- `parser_prompt_version` disimpan sebagai `promptVersion` pada hasil parsing yang berasal dari Gemini.

### `POST {AI_SERVICE_URL}/parse-order`
**Request (dikirim oleh Backend via Axios):**
```json
{
  "raw_text": "Sore kak, mau pesan kaus 3 lusin 45rb/pcs atas nama HMJ Manajemen, deadline 20 Desember. DP dulu ya.",
  "tanggal_referensi": "2026-12-05"
}
```
- `raw_text`: teks chat/Excel pelanggan (wajib, min 1 karakter).
- `tanggal_referensi`: format ISO `YYYY-MM-DD`, acuan untuk tanggal relatif ("besok", tanggal tanpa tahun). Backend mengirim tanggal hari ini.

**Response `200 OK`:**
```json
{
  "intent": "pesanan_baru",
  "nama_pelanggan": "HMJ Manajemen",
  "daftar_barang": [
    { "produk": "Kaos", "jumlah": 36, "satuan": "pcs", "catatan": null, "harga_satuan": 45000 }
  ],
  "deadline": "2026-12-20",
  "status_pembayaran": "DP",
  "raw_text": "Sore kak, mau pesan kaus 3 lusin ...",
  "confidence": 0.95,
  "sumber": "llm",
  "model": "gemini/gemini-3.5-flash-lite"
}
```
- `harga_satuan` (per barang): harga per pcs dalam Rupiah yang disebut/dikonfirmasi pelanggan; `null` jika hanya total/budget/besaran DP yang disebut atau harga tidak disebut.
- `status_pembayaran`: `"DP"` / `"Lunas"` / `null`, berdasarkan pernyataan pelanggan di chat; selalu `null` untuk intent selain `pesanan_baru`.
- `sumber`:
  - `"llm"`: hasil Gemini.
  - `"rule_based"`: Gemini gagal (API key kosong, timeout, kuota habis/HTTP 429, JSON tidak valid); hasil dari parser regex, `confidence` <= 0.7.
  - `"pre_filter"`: pesan jelas bukan pesanan (pertanyaan/keluhan/lainnya) menurut intent model; Gemini tidak dipanggil, `daftar_barang` kosong.

**Pemetaan di Backend Express (`backend/src/lib/ai-service.ts`):**
- `intent`:
  - `"pesanan_baru"` -> `PEMESANAN` (`"Pemesanan"`)
  - `"pertanyaan_produk"` -> `TANYA_PRODUK` (`"Tanya Produk"`)
  - `"keluhan"` -> `KELUHAN` (`"Keluhan"`)
  - `"lainnya"` -> `LAINNYA` (`"Lainnya"`)
- `nama_pelanggan` -> `extracted.customer`, `deadline` -> `extracted.deadline`, `confidence` -> `intentConfidence`, `model` -> `modelName`.
- `daftar_barang[0].produk` -> `extracted.product`, `daftar_barang[0].jumlah` -> `extracted.quantity`, `daftar_barang[0].catatan` -> `extracted.notes`. Barang tambahan (`daftar_barang[1..]`) ditulis ke `extracted.notes` agar tidak hilang.
- `daftar_barang[0].harga_satuan` -> `extracted.unitPrice` (string Rupiah, kosong jika tidak disebut → admin memakai harga master produk). Harga barang tambahan ikut ditulis di `extracted.notes`.
- `status_pembayaran` -> `extracted.paymentStatus` (`"DP"` / `"Lunas"` / `""`; Frontend memakai `"Belum Bayar"` jika kosong).
- `uncertainFields` dihitung backend untuk intent `PEMESANAN`: kolom Nama pemesan / Jenis produk / Jumlah (pcs) / Tenggat yang kosong, ditambah `"Status pembayaran (cek bukti transfer)"` setiap kali status pembayaran terisi dari chat (pengakuan pelanggan wajib diverifikasi admin).

**Penanganan Kegagalan:**
- `sumber="rule_based"` -> respons tetap `200` dengan `serviceMode: "fallback"` dan `serviceNotice` yang meminta admin memeriksa ulang seluruh kolom.
- `AI_SERVICE_URL` belum dikonfigurasi, `ai-service` tidak terjangkau/timeout, respons non-2xx, atau respons tidak sesuai kontrak -> Backend mencatat log berstatus `FAILED` (beserta `modelName` dan `errorMessage`) di tabel `ai_parse_logs` dan mengembalikan `503 AI_SERVICE_UNAVAILABLE` dengan pesan yang jelas ke Frontend.

---

## 4. Kontrak Backend Express <-> Model Risiko (`ai-service` FastAPI)

Model risiko keterlambatan (dibangun tim Data Science, artefak `ai-service/models/risk_model.joblib`)
dilayani **ai-service yang sama** dengan AI Order Parsing. Tidak ada layanan/URL terpisah.

Konfigurasi env di backend:
- `AI_SERVICE_URL` (sama dengan bagian 3)
- `RISK_SERVICE_TIMEOUT_MS=5000`
- `RISK_STRICT_MODE=false` (jika `true`, kegagalan ai-service dibalas `503 AI_SERVICE_UNAVAILABLE` alih-alih memakai baseline)

Implementasi client: `backend/src/lib/risk-service.ts` (`evaluateOrderRisk`).

### `POST {AI_SERVICE_URL}/risk-score`
**Request (dikirim oleh Backend via Axios):**
```json
{
  "barang": "Jaket Angkatan",
  "jumlah": 120,
  "progres": "Diterima",
  "estimasi_sisa_pengerjaan": 10,
  "sisa_hari_deadline": 5
}
```
- `barang`: nama produk master (8 kategori resmi).
- `progres`: `PENGAJUAN` -> `"Pengajuan"`, `DITERIMA` -> `"Diterima"`, `PRODUKSI` -> `"Produksi"`, `SELESAI` & `DIKIRIM` -> `"Selesai"`.
- `estimasi_sisa_pengerjaan`: `order.estimatedRemainingDays` (hari).
- `sisa_hari_deadline`: selisih hari (UTC) dari waktu penilaian ke `deadlineAt`; negatif jika sudah lewat.

**Response `200 OK`:**
```json
{
  "risk_score": 0.8786,
  "level": "Tinggi",
  "alasan": "Deadline tinggal 5 hari untuk 120 Jaket Angkatan, sedangkan estimasi sisa pengerjaan 10 hari (kekurangan 5 hari; status: Diterima).",
  "model_version": "1.0.0",
  "thresholds": { "sedang": 0.4, "tinggi": 0.7 },
  "features_used": { "...": "..." }
}
```

**Pemetaan di Backend Express:**
- `score` = `round(risk_score × 100)` (integer `0`–`100`).
- `category`: `level` `"Rendah"`/`"Sedang"`/`"Tinggi"` -> `RENDAH`/`SEDANG`/`TINGGI` (ambang model: < 0.40 / 0.40–0.69 / ≥ 0.70).
- `reason` = `alasan`; `modelVersion` = `"ai-risk-model-v<model_version>"`, `serviceMode: "live"`.
- Jika ai-service melaporkan `model_version: "rule-based-fallback"` (artefak gagal dimuat): `serviceMode: "fallback"` dengan pemberitahuan.

**Penanganan Kegagalan:**
- `AI_SERVICE_URL` kosong, ai-service tidak aktif/timeout, atau input ditolak (mis. HTTP 422 produk di luar 8 kategori) ->
  skor dihitung rumus baseline lokal `ds-baseline-v1` (`50 + 50 × (sisa_kerja − sisa_hari) / sisa_kerja`, kategori 0–33 / 34–66 / 67–100) dengan `serviceNotice` yang menjelaskan penyebabnya.
- Setiap hasil penilaian disimpan ke tabel `risk_assessments` (beserta snapshot fitur & `modelVersion`) dan ditampilkan pada Dashboard, Antrean Prioritas, serta Detail Pesanan.
- Badge Dashboard (`dsInsights.serviceMode`) bernilai `"live"` jika penilaian risiko terakhir berasal dari `ai-risk-model-*`.
