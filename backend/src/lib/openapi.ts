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
    "/dashboard": {
      get: { summary: "Statistik produksi, antrean prioritas, intent summary, dan insight Data Science" },
    },
    "/queue": {
      get: { summary: "Antrean prioritas produksi & rekomendasi kapasitas mesin bordir" },
    },
    "/orders": {
      get: { summary: "Daftar pesanan dengan pencarian, filter status/tenggat, sorting, dan paginasi" },
      post: { summary: "Buat pesanan baru (validasi Joi + evaluasi risiko model ai-service)" },
    },
    "/orders/export": {
      get: { summary: "Ekspor daftar pesanan terfilter dalam format CSV UTF-8" },
    },
    "/orders/{id}": {
      get: { summary: "Detail lengkap pesanan beserta rincian per orang, riwayat status, dan riwayat risiko" },
      patch: { summary: "Perbarui metadata pesanan (pembayaran, sisa pcs, catatan, desain)" },
      delete: { summary: "Hapus pesanan beserta relasi detail & riwayatnya" },
    },
    "/orders/{id}/status": {
      patch: { summary: "Perbarui tahap status produksi & hitung ulang skor risiko (model ai-service)" },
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
  },
};
