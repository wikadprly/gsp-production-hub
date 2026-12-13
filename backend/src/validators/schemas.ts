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
  size: Joi.string().trim().min(1).max(40).required().messages({
    "string.empty": "Ukuran pada rincian wajib diisi.",
    "any.required": "Ukuran pada rincian wajib diisi.",
  }),
  sleeve: Joi.string().valid("Pendek", "Panjang").default("Pendek"),
  nameTag: Joi.string().trim().allow("").max(80).default(""),
  logo: Joi.string().trim().allow("").max(80).default("Tanpa logo"),
  extra: Joi.string().trim().allow("").max(120).default(""),
  notes: Joi.string().trim().allow("").max(300).default(""),
  uncertain: Joi.boolean().default(false),
  completed: Joi.boolean().default(false),
  completedAt: Joi.string().isoDate().allow(null, "").optional(),
});

export const createCustomerSchema = Joi.object({
  name: Joi.string().trim().min(2).max(160).required().messages({
    "string.empty": "Nama customer / organisasi wajib diisi.",
    "string.min": "Nama customer minimal 2 karakter.",
    "any.required": "Nama customer / organisasi wajib diisi.",
  }),
  organization: Joi.string().trim().allow("", null).max(160).optional(),
  phone: Joi.string().trim().allow("", null).max(40).optional(),
  email: Joi.string().trim().email().allow("", null).max(160).optional().messages({
    "string.email": "Format email customer tidak valid.",
  }),
  address: Joi.string().trim().allow("", null).max(500).optional(),
  notes: Joi.string().trim().allow("", null).max(1000).optional(),
});

export const updateCustomerSchema = Joi.object({
  name: Joi.string().trim().min(2).max(160).optional(),
  organization: Joi.string().trim().allow("", null).max(160).optional(),
  phone: Joi.string().trim().allow("", null).max(40).optional(),
  email: Joi.string().trim().email().allow("", null).max(160).optional().messages({
    "string.email": "Format email customer tidak valid.",
  }),
  address: Joi.string().trim().allow("", null).max(500).optional(),
  notes: Joi.string().trim().allow("", null).max(1000).optional(),
})
  .min(1)
  .messages({
    "object.min": "Minimal satu kolom data customer harus diubah.",
  });

export const customersListQuerySchema = Joi.object({
  q: Joi.string().trim().allow("").max(120).default(""),
  sort: Joi.string().valid("recent", "orders", "name").default("recent"),
  repeatOnly: Joi.boolean().default(false),
  page: Joi.number().integer().min(1).default(1),
  pageSize: Joi.number().integer().min(5).max(100).default(25),
});

export const createOrderSchema = Joi.object({
  customerId: Joi.string().trim().allow("", null).max(100).optional(),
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
  unitPrice: Joi.number().integer().min(1).max(100000000).required().messages({
    "number.base": "Harga per pcs harus berupa angka.",
    "number.min": "Harga per pcs wajib lebih dari Rp0.",
    "any.required": "Harga per pcs wajib diisi (> 0).",
  }),
  paymentStatus: Joi.string().valid("Belum Bayar", "DP", "Lunas").default("Belum Bayar"),
  estimatedDurationDays: Joi.number().integer().min(1).max(365).optional(),
  allowPartialDelivery: Joi.boolean().default(false),
  channel: Joi.string().valid("WHATSAPP", "INSTAGRAM", "OFFLINE", "EXCEL").default("WHATSAPP"),
  aiParseLogId: Joi.string().trim().allow("").optional(),
  details: Joi.array().items(detailRowSchema).default([]),
}).custom((value, helpers) => {
  if (value.deadline && value.received && value.deadline < value.received) {
    return helpers.error("order.deadlineBeforeReceived");
  }
  if (value.design) {
    try {
      const parsed = new URL(value.design);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        return helpers.error("order.invalidDesignUrl");
      }
    } catch {
      return helpers.error("order.invalidDesignUrl");
    }
  }
  if (Array.isArray(value.details) && value.details.length > 0 && value.details.length !== value.quantity) {
    return helpers.error("order.detailsQtyMismatch", {
      detailsCount: value.details.length,
      quantity: value.quantity,
    });
  }
  return value;
}).messages({
  "order.deadlineBeforeReceived": "Tenggat harus sama dengan atau setelah tanggal masuk.",
  "order.invalidDesignUrl": "Format tautan desain harus berupa URL http:// atau https:// yang valid.",
  "order.detailsQtyMismatch":
    "Jumlah rincian ({{#detailsCount}} item) belum sesuai dengan total pesanan ({{#quantity}} pcs).",
});

export const updateOrderSchema = Joi.object({
  customerId: Joi.string().trim().allow("", null).max(100).optional(),
  customer: Joi.string().trim().min(2).max(160).optional(),
  customerContact: Joi.string().trim().allow("", null).max(120).optional(),
  taskName: Joi.string().trim().min(2).max(200).optional(),
  product: Joi.string().trim().min(1).max(160).optional(),
  quantity: Joi.number().integer().min(1).max(10000).optional().messages({
    "number.min": "Jumlah pesanan wajib lebih dari 0.",
  }),
  received: Joi.string().pattern(ISO_DATE_REGEX).optional(),
  deadline: Joi.string().pattern(ISO_DATE_REGEX).optional(),
  estimatedDurationDays: Joi.number().integer().min(1).max(365).optional(),
  paymentStatus: Joi.string().valid("Belum Bayar", "DP", "Lunas").optional(),
  remaining: Joi.number().integer().min(0).max(10000).optional(),
  unitPrice: Joi.number().integer().min(1).max(100000000).optional().messages({
    "number.min": "Harga per pcs wajib lebih dari Rp0.",
  }),
  allowPartialDelivery: Joi.boolean().optional(),
  channel: Joi.string().valid("WHATSAPP", "INSTAGRAM", "OFFLINE", "EXCEL").optional(),
  design: Joi.string().trim().allow("").max(500).optional(),
  notes: Joi.string().trim().allow("").max(2000).optional(),
})
  .min(1)
  .custom((value, helpers) => {
    if (value.deadline && value.received && value.deadline < value.received) {
      return helpers.error("order.deadlineBeforeReceived");
    }
    if (value.design) {
      try {
        const parsed = new URL(value.design);
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
          return helpers.error("order.invalidDesignUrl");
        }
      } catch {
        return helpers.error("order.invalidDesignUrl");
      }
    }
    return value;
  })
  .messages({
    "object.min": "Minimal satu data perubahan harus diisi.",
    "order.deadlineBeforeReceived": "Tenggat harus sama dengan atau setelah tanggal masuk.",
    "order.invalidDesignUrl": "Format tautan desain harus berupa URL http:// atau https:// yang valid.",
  });

export const updateOrderStatusSchema = Joi.object({
  status: Joi.string()
    .valid("Diterima", "Produksi", "Selesai")
    .required()
    .messages({
      "any.only":
        "Perubahan status manual hanya diperbolehkan untuk Diterima, Produksi, atau Selesai. Status pengiriman diperbarui otomatis melalui Catat Pengiriman.",
      "any.required": "Status baru wajib dipilih.",
    }),
  note: Joi.string().trim().allow("").max(300).optional(),
});

export const createShipmentSchema = Joi.object({
  quantity: Joi.number().integer().min(1).max(10000).required().messages({
    "number.base": "Jumlah kirim harus berupa angka.",
    "number.min": "Jumlah kirim minimal 1 pcs.",
    "any.required": "Jumlah pcs pengiriman wajib diisi.",
  }),
  shippedAt: Joi.string().pattern(ISO_DATE_REGEX).optional(),
  recipientName: Joi.string().trim().allow("", null).max(120).optional(),
  courier: Joi.string().trim().allow("", null).max(100).optional(),
  trackingNumber: Joi.string().trim().allow("", null).max(100).optional(),
  notes: Joi.string().trim().allow("", null).max(500).optional(),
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
  customerId: Joi.string().trim().allow("").max(100).default(""),
  partialOnly: Joi.boolean().default(false),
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

export const whatsappConfigSchema = Joi.object({
  phoneNumberId: Joi.string().trim().allow("").max(80).optional(),
  businessAccountId: Joi.string().trim().allow("").max(80).optional(),
  accessToken: Joi.string().trim().allow("").max(1000).optional(),
  verifyToken: Joi.string().trim().min(4).max(160).optional(),
  appSecret: Joi.string().trim().allow("").max(200).optional(),
  autoReplyEnabled: Joi.boolean().optional(),
})
  .min(1)
  .messages({
    "object.min": "Minimal satu pengaturan WhatsApp harus dikirim.",
  });

export const whatsappTestSendSchema = Joi.object({
  phoneNumber: Joi.string().trim().min(8).max(30).required().messages({
    "string.empty": "Nomor WhatsApp tujuan wajib diisi.",
    "any.required": "Nomor WhatsApp tujuan wajib diisi.",
  }),
  text: Joi.string().trim().min(2).max(1000).optional(),
});

export const whatsappReplySchema = Joi.object({
  phoneNumber: Joi.string().trim().min(6).max(30).required(),
  customerId: Joi.string().trim().allow("", null).max(100).optional(),
  orderId: Joi.string().trim().allow("", null).max(100).optional(),
  text: Joi.string().trim().min(1).max(4000).required().messages({
    "string.empty": "Teks balasan tidak boleh kosong.",
    "any.required": "Teks balasan wajib diisi.",
  }),
});

export const whatsappMessagesQuerySchema = Joi.object({
  phoneNumber: Joi.string().trim().allow("").max(30).default(""),
  customerId: Joi.string().trim().allow("").max(100).default(""),
  filter: Joi.string().valid("all", "handoff", "order", "complaint").default("all"),
  limit: Joi.number().integer().min(5).max(200).default(50),
});

export const aiReportGenerateSchema = Joi.object({
  periodPreset: Joi.string().valid("7d", "30d", "month", "custom").default("30d"),
  dateFrom: Joi.string().pattern(ISO_DATE_REGEX).optional(),
  dateTo: Joi.string().pattern(ISO_DATE_REGEX).optional(),
  focusPrompt: Joi.string().trim().allow("", null).max(500).optional(),
});

export const knowledgeCreateSchema = Joi.object({
  title: Joi.string().trim().min(3).max(160).required().messages({
    "string.empty": "Judul dokumen pengetahuan wajib diisi.",
    "any.required": "Judul dokumen pengetahuan wajib diisi.",
  }),
  category: Joi.string().valid("PRODUK", "FAQ", "SOP", "RIWAYAT_PESANAN").default("FAQ"),
  content: Joi.string().trim().min(10).max(4000).required().messages({
    "string.empty": "Isi konten pengetahuan wajib diisi.",
    "string.min": "Konten minimal 10 karakter.",
    "any.required": "Isi konten pengetahuan wajib diisi.",
  }),
});

export const knowledgeQuerySchema = Joi.object({
  q: Joi.string().trim().allow("").max(300).default(""),
  category: Joi.string().valid("PRODUK", "FAQ", "SOP", "RIWAYAT_PESANAN", "").default(""),
  limit: Joi.number().integer().min(1).max(50).default(12),
});
