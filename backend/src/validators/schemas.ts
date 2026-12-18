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

export const updateProfileSchema = Joi.object({
  name: Joi.string().trim().min(2).max(120).optional(),
  email: Joi.string().trim().email().max(160).optional(),
  currentPassword: Joi.string().min(1).required().messages({
    "string.empty": "Kata sandi saat ini wajib diisi untuk konfirmasi.",
    "any.required": "Kata sandi saat ini wajib diisi untuk konfirmasi.",
  }),
})
  .or("name", "email")
  .messages({
    "object.missing": "Isi nama atau email yang ingin diubah.",
  });

export const changePasswordSchema = Joi.object({
  currentPassword: Joi.string().min(1).required().messages({
    "string.empty": "Kata sandi saat ini wajib diisi.",
    "any.required": "Kata sandi saat ini wajib diisi.",
  }),
  newPassword: Joi.string().min(8).max(128).required().messages({
    "string.empty": "Kata sandi baru wajib diisi.",
    "string.min": "Kata sandi baru minimal 8 karakter.",
    "any.required": "Kata sandi baru wajib diisi.",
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

export const aiReportGenerateSchema = Joi.object({
  periodPreset: Joi.string().valid("7d", "30d", "month", "custom").default("30d"),
  dateFrom: Joi.string().pattern(ISO_DATE_REGEX).optional(),
  dateTo: Joi.string().pattern(ISO_DATE_REGEX).optional(),
  focusPrompt: Joi.string().trim().allow("", null).max(500).optional(),
});

export const portfolioListQuerySchema = Joi.object({
  section: Joi.string().valid("PRODUCT", "GALLERY").optional(),
});

export const createPortfolioSchema = Joi.object({
  section: Joi.string().valid("PRODUCT", "GALLERY").default("GALLERY"),
  category: Joi.string().valid("KEMEJA", "JAKET", "KAOS", "ATRIBUT").default("ATRIBUT"),
  name: Joi.string().trim().min(2).max(160).required().messages({
    "string.empty": "Nama item portofolio wajib diisi.",
    "any.required": "Nama item portofolio wajib diisi.",
  }),
  description: Joi.string().trim().min(2).max(2000).required().messages({
    "string.empty": "Deskripsi portofolio wajib diisi.",
    "any.required": "Deskripsi portofolio wajib diisi.",
  }),
  tone: Joi.string().trim().valid("sky", "navy", "slate", "cream", "aqua", "blue", "amber", "mint").default("sky"),
  cropPosition: Joi.string().trim().valid("left", "center", "right").default("center"),
  imageUrl: Joi.string().trim().max(500).allow("", null).default(null),
  sortOrder: Joi.number().integer().min(0).max(10000).default(0),
  isActive: Joi.boolean().default(true),
});

export const updatePortfolioSchema = Joi.object({
  section: Joi.string().valid("PRODUCT", "GALLERY").optional(),
  category: Joi.string().valid("KEMEJA", "JAKET", "KAOS", "ATRIBUT").optional(),
  name: Joi.string().trim().min(2).max(160).optional(),
  description: Joi.string().trim().min(2).max(2000).optional(),
  tone: Joi.string().trim().valid("sky", "navy", "slate", "cream", "aqua", "blue", "amber", "mint").optional(),
  cropPosition: Joi.string().trim().valid("left", "center", "right").optional(),
  imageUrl: Joi.string().trim().max(500).allow("", null).optional(),
  sortOrder: Joi.number().integer().min(0).max(10000).optional(),
  isActive: Joi.boolean().optional(),
})
  .min(1)
  .messages({ "object.min": "Minimal satu data portofolio harus diubah." });
