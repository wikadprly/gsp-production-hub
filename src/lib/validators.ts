import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().trim().email("Format email tidak valid."),
  password: z.string().min(1, "Kata sandi wajib diisi."),
});

export const detailRowSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1, "Nama penerima pada rincian wajib diisi."),
  size: z.string().trim().min(1).default("M"),
  sleeve: z.enum(["Pendek", "Panjang"]).default("Pendek"),
  nameTag: z.string().trim().optional().default(""),
  logo: z.string().trim().optional().default("Tanpa logo"),
  extra: z.string().trim().optional().default(""),
  notes: z.string().trim().optional().default(""),
  uncertain: z.boolean().optional().default(false),
});

export const createOrderSchema = z
  .object({
    customer: z.string().trim().min(2, "Nama pemesan / organisasi minimal 2 karakter."),
    taskName: z.string().trim().optional(),
    customerContact: z.string().trim().optional(),
    product: z.string().trim().min(1, "Pilih jenis produk."),
    quantity: z.coerce.number().int().min(1, "Jumlah minimal 1 pcs.").max(10000),
    received: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal masuk harus YYYY-MM-DD."),
    deadline: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tenggat harus YYYY-MM-DD."),
    design: z.string().trim().optional().default(""),
    notes: z.string().trim().optional().default(""),
    unitPrice: z.coerce.number().int().min(0).optional().default(0),
    paymentStatus: z.enum(["Belum Bayar", "DP", "Lunas"]).optional().default("Belum Bayar"),
    estimatedDurationDays: z.coerce.number().int().min(1).max(365).optional(),
    channel: z.enum(["WHATSAPP", "INSTAGRAM", "OFFLINE", "EXCEL"]).optional().default("WHATSAPP"),
    aiParseLogId: z.string().trim().optional(),
    details: z.array(detailRowSchema).optional().default([]),
  })
  .refine((data) => data.deadline >= data.received, {
    message: "Tenggat harus sama dengan atau setelah tanggal masuk.",
    path: ["deadline"],
  });

export const updateOrderStatusSchema = z.object({
  status: z.enum(["Pengajuan", "Diterima", "Produksi", "Selesai", "Dikirim"]),
  note: z.string().trim().max(300).optional(),
});

export const updateOrderSchema = z.object({
  paymentStatus: z.enum(["Belum Bayar", "DP", "Lunas"]).optional(),
  remaining: z.coerce.number().int().min(0).optional(),
  unitPrice: z.coerce.number().int().min(0).optional(),
  design: z.string().trim().optional(),
  notes: z.string().trim().optional(),
});

export const updateOrderItemsSchema = z.object({
  details: z.array(detailRowSchema),
});

export const aiParseSchema = z.object({
  text: z.string().trim().min(5, "Teks pesanan terlalu pendek untuk diproses AI."),
  sourceChannel: z.enum(["WHATSAPP", "INSTAGRAM", "OFFLINE", "EXCEL"]).optional().default("WHATSAPP"),
});

export const aiParseNamesSchema = z.object({
  text: z.string().trim().min(3, "Daftar nama tidak boleh kosong."),
});
