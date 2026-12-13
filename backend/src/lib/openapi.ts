export const openApiSpec = {
  openapi: "3.0.3",
  info: {
    title: "GSP Apparel Production Hub API",
    version: "1.0.0",
    description:
      "Decoupled Express REST API (/api/v1) untuk Sistem Manajemen Pesanan, AI Parsing, dan Prediksi Risiko Produksi Konveksi GSP Apparel.",
  },
  servers: [
    { url: "/api/v1", description: "Version 1 REST API" },
  ],
  paths: {
    "/health": { get: { summary: "Health check backend, PostgreSQL, dan status ai-service (parsing & model risiko)" } },
    "/auth/login": { post: { summary: "Login admin (set httpOnly cookie + return Bearer token)" } },
    "/auth/logout": { post: { summary: "Logout admin dan hapus sesi cookie" } },
    "/auth/me": { get: { summary: "Ambil profil admin yang sedang login" } },
    "/products": { get: { summary: "Daftar master produk GSP Apparel" } },
    "/customers": {
      get: { summary: "Daftar customer/pemesan beserta total pesanan & indikator repeat order" },
      post: { summary: "Tambah data customer baru" },
    },
    "/customers/{id}": {
      get: { summary: "Detail customer beserta seluruh riwayat pesanan terkait" },
      patch: { summary: "Perbarui data profil customer & sinkronkan pesanan terkait" },
      delete: { summary: "Hapus customer (hanya jika belum memiliki pesanan)" },
    },
    "/dashboard": {
      get: { summary: "Statistik produksi, pengiriman bertahap, customer, prioritas, & insight DS" },
    },
    "/queue": {
      get: { summary: "Antrean prioritas produksi (termasuk pesanan Dikirim Sebagian) & kapasitas bordir" },
    },
    "/orders": {
      get: { summary: "Daftar pesanan dengan filter status, tenggat, customerId, partialOnly, sorting, & paginasi" },
      post: { summary: "Buat pesanan baru, otomatis ditautkan ke data Customer & dievaluasi risikonya" },
    },
    "/orders/export": {
      get: { summary: "Ekspor daftar pesanan terfilter dalam format CSV UTF-8 (termasuk kolom pengiriman parsial)" },
    },
    "/orders/{id}": {
      get: { summary: "Detail lengkap pesanan beserta data customer, rincian, tahap pengiriman, & riwayat risiko" },
      patch: { summary: "Edit penuh data pesanan (customer, produk, jumlah, tanggal, harga, pembayaran, catatan)" },
      delete: { summary: "Hapus pesanan beserta relasi detail & riwayatnya" },
    },
    "/orders/{id}/status": {
      patch: { summary: "Perbarui tahap status produksi (termasuk Dikirim Sebagian) & hitung ulang risiko" },
    },
    "/orders/{id}/shipments": {
      post: { summary: "Catat tahap pengiriman bertahap/parsial (otomatis hitung sisa kirim & status)" },
    },
    "/orders/{id}/shipments/{shipmentId}": {
      delete: { summary: "Batalkan satu catatan tahap pengiriman dan hitung ulang sisa kirim" },
    },
    "/orders/{id}/items": {
      put: { summary: "Simpan ulang daftar rincian per orang (nama, ukuran, lengan, name tag, logo)" },
    },
    "/orders/{id}/risk/reassess": {
      post: { summary: "Hitung ulang skor risiko keterlambatan via model risiko ai-service & simpan riwayat" },
    },
    "/ai/parse": {
      post: { summary: "Klasifikasi intent & ekstraksi pesanan via Backend Gen AI + simpan ke ai_parse_logs" },
    },
    "/ai/parse-names": {
      post: { summary: "Ekstrak daftar nama/ukuran/lengan dari teks mentah WA/Excel" },
    },
    "/ai/logs": {
      get: { summary: "Ambil riwayat pemrosesan Gen AI yang tersimpan di PostgreSQL" },
    },
    "/ai/logs/{id}": {
      get: { summary: "Ambil detail satu riwayat pemrosesan AI" },
      delete: { summary: "Hapus satu catatan riwayat pemrosesan AI tanpa menghapus pesanan terkait" },
    },
    "/ai/logs/{id}/status": {
      patch: { summary: "Perbarui status tindak lanjut riwayat AI (DRAFT, REVIEWED, REJECTED)" },
    },
    "/ai/reports/generate": {
      post: { summary: "Hasilkan laporan operasional otomatis oleh AI & simpan ke ai_reports" },
    },
    "/ai/reports": {
      get: { summary: "Daftar riwayat laporan otomatis AI" },
    },
    "/ai/reports/{id}": {
      delete: { summary: "Hapus satu laporan otomatis AI" },
    },
    "/ai/knowledge": {
      get: { summary: "Cari / daftar dokumen basis pengetahuan dengan Vector Search (pgvector / cosine)" },
      post: { summary: "Tambah dokumen basis pengetahuan & hitung embedding vector" },
    },
    "/ai/knowledge/{id}": {
      delete: { summary: "Hapus dokumen basis pengetahuan" },
    },
    "/whatsapp/webhook": {
      get: { summary: "Verifikasi webhook Meta WhatsApp Business Cloud API" },
      post: { summary: "Terima pesan masuk WhatsApp Business & jalankan balasan otomatis AI Chatbot terpadu" },
    },
    "/whatsapp/status": {
      get: { summary: "Status koneksi Meta WhatsApp Business Cloud API, konfigurasi, & statistik" },
    },
    "/whatsapp/config": {
      put: { summary: "Simpan kredensial Meta WhatsApp Business & toggle Balas Otomatis AI" },
    },
    "/whatsapp/test-connection": {
      post: { summary: "Verifikasi langsung nomor WhatsApp Business ke Meta Graph API" },
    },
    "/whatsapp/test-send": {
      post: { summary: "Kirim pesan uji nyata ke nomor WhatsApp via Meta Cloud API" },
    },
    "/whatsapp/messages": {
      get: { summary: "Log pesan masuk WhatsApp Business, balasan otomatis AI, & antrean tindak lanjut" },
    },
    "/whatsapp/reply": {
      post: { summary: "Kirim balasan langsung dari admin ke WhatsApp customer via Meta Cloud API" },
    },
  },
};
