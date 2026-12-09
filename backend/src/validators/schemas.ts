import Joi from "joi";

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const loginSchema = Joi.object({
  email: Joi.string().trim().email().required().messages({
    "string.empty": "Email wajib diisi.",
    "string.email": "Format email tidak valid.",
    "any.required": "Email wajib diisi.",
  }),
  password: Joi.string().min(1).required().messages({
    "string.empty": "Kata sandi wajib diisi.",
    "any.required": "Kata sandi wajib diisi.",
  }),
});

export const detailRowSchema = Joi.object({
  id: Joi.string().optional(),
  name: Joi.string().trim().min(1).max(120).required().messages({
    "string.empty": "Nama penerima pada rincian wajib diisi.",
    "any.required": "Nama penerima pada rincian wajib diisi.",
  }),
  size: Joi.string().trim().min(1).max(40).default("M"),
  sleeve: Joi.string().valid("Pendek", "Panjang").default("Pendek"),
  nameTag: Joi.string().trim().allow("").max(80).default(""),
  logo: Joi.string().trim().allow("").max(80).default("Tanpa logo"),
  extra: Joi.string().trim().allow("").max(120).default(""),
  notes: Joi.string().trim().allow("").max(300).default(""),
  uncertain: Joi.boolean().default(false),
  completed: Joi.boolean().default(false),
  completedAt: Joi.string().isoDate().allow(null, "").optional(),
});

export const createOrderSchema = Joi.object({
  customer: Joi.string().trim().min(2).max(160).required().messages({
    "string.empty": "Nama pemesan / organisasi wajib diisi.",
    "string.min": "Nama pemesan / organisasi minimal 2 karakter.",
    "any.required": "Nama pemesan / organisasi wajib diisi.",
  }),
  taskName: Joi.string().trim().allow("").max(200).optional(),
  customerContact: Joi.string().trim().allow("", null).max(120).optional(),
  product: Joi.string().trim().min(1).required().messages({
    "string.empty": "Pilih jenis produk terlebih dahulu.",
    "any.required": "Pilih jenis produk terlebih dahulu.",
  }),
  quantity: Joi.number().integer().min(1).max(10000).required().messages({
    "number.base": "Jumlah pesanan harus berupa angka.",
    "number.min": "Jumlah minimal 1 pcs.",
    "number.max": "Jumlah maksimal 10.000 pcs per pesanan.",
    "any.required": "Jumlah pesanan wajib diisi.",
  }),
  received: Joi.string().pattern(ISO_DATE_REGEX).required().messages({
    "string.pattern.base": "Format tanggal masuk harus YYYY-MM-DD.",
    "any.required": "Tanggal masuk wajib diisi.",
  }),
  deadline: Joi.string().pattern(ISO_DATE_REGEX).required().messages({
    "string.pattern.base": "Format tenggat harus YYYY-MM-DD.",
    "any.required": "Tenggat wajib diisi.",
  }),
  design: Joi.string().trim().allow("").max(500).default(""),
  notes: Joi.string().trim().allow("").max(2000).default(""),
  unitPrice: Joi.number().integer().min(0).max(100000000).default(0),
  paymentStatus: Joi.string().valid("Belum Bayar", "DP", "Lunas").default("Belum Bayar"),
  estimatedDurationDays: Joi.number().integer().min(1).max(365).optional(),
  channel: Joi.string().valid("WHATSAPP", "INSTAGRAM", "OFFLINE", "EXCEL").default("WHATSAPP"),
  aiParseLogId: Joi.string().trim().allow("").optional(),
  details: Joi.array().items(detailRowSchema).default([]),
}).custom((value, helpers) => {
  if (value.deadline && value.received && value.deadline < value.received) {
    return helpers.error("order.deadlineBeforeReceived");
  }
  return value;
}).messages({
  "order.deadlineBeforeReceived": "Tenggat harus sama dengan atau setelah tanggal masuk.",
});

export const updateOrderSchema = Joi.object({
  paymentStatus: Joi.string().valid("Belum Bayar", "DP", "Lunas").optional(),
  remaining: Joi.number().integer().min(0).max(10000).optional(),
  unitPrice: Joi.number().integer().min(0).max(100000000).optional(),
  design: Joi.string().trim().allow("").max(500).optional(),
  notes: Joi.string().trim().allow("").max(2000).optional(),
})
  .min(1)
  .messages({
    "object.min": "Minimal satu data perubahan harus diisi.",
  });

export const updateOrderStatusSchema = Joi.object({
  status: Joi.string()
    .valid("Pengajuan", "Diterima", "Produksi", "Selesai", "Dikirim")
    .required()
    .messages({
      "any.only": "Status harus salah satu dari: Pengajuan, Diterima, Produksi, Selesai, Dikirim.",
      "any.required": "Status baru wajib dipilih.",
    }),
  note: Joi.string().trim().allow("").max(300).optional(),
});

export const updateOrderItemsSchema = Joi.object({
  details: Joi.array().items(detailRowSchema).required().messages({
    "any.required": "Daftar rincian per orang wajib dikirim.",
  }),
  syncQuantity: Joi.boolean().default(false),
});

export const ordersListQuerySchema = Joi.object({
  q: Joi.string().trim().allow("").max(120).default(""),
  status: Joi.string().trim().allow("").default(""),
  deadline: Joi.string().trim().allow("").default(""),
  sort: Joi.string()
    .valid("risk", "deadline", "newest", "Risiko Tertinggi", "Tenggat Terdekat", "Terbaru")
    .default("risk"),
  page: Joi.number().integer().min(1).default(1),
  pageSize: Joi.number().integer().min(5).max(100).default(25),
});

export const queueQuerySchema = Joi.object({
  limit: Joi.number().integer().min(5).max(100).default(40),
});

export const aiParseSchema = Joi.object({
  text: Joi.string().trim().min(5).max(5000).required().messages({
    "string.empty": "Teks pesanan tidak boleh kosong.",
    "string.min": "Teks pesanan terlalu pendek untuk diproses AI (minimal 5 karakter).",
    "string.max": "Teks pesanan terlalu panjang (maksimal 5.000 karakter).",
    "any.required": "Teks pesanan wajib diisi.",
  }),
  sourceChannel: Joi.string().valid("WHATSAPP", "INSTAGRAM", "OFFLINE", "EXCEL").default("WHATSAPP"),
});

export const aiParseNamesSchema = Joi.object({
  text: Joi.string().trim().min(3).max(8000).required().messages({
    "string.empty": "Daftar nama tidak boleh kosong.",
    "string.min": "Daftar nama terlalu pendek (minimal 3 karakter).",
    "any.required": "Daftar nama wajib diisi.",
  }),
  product: Joi.string().trim().allow("").max(100).optional(),
});

export const aiLogsQuerySchema = Joi.object({
  intent: Joi.string().valid("PEMESANAN", "TANYA_PRODUK", "KELUHAN", "LAINNYA", "").default(""),
  status: Joi.string().valid("DRAFT", "REVIEWED", "SAVED", "REJECTED", "FAILED", "").default(""),
  page: Joi.number().integer().min(1).default(1),
  pageSize: Joi.number().integer().min(5).max(50).default(15),
});

export const updateAiLogStatusSchema = Joi.object({
  status: Joi.string()
    .valid("DRAFT", "REVIEWED", "REJECTED")
    .required()
    .messages({
      "any.only":
        "Status hanya dapat diubah ke Menunggu Tindak Lanjut, Sudah Ditangani, atau Diabaikan.",
      "any.required": "Status baru wajib dipilih.",
    }),
});
