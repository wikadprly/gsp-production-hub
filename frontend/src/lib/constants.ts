import type { PaymentStatusLabel, Status } from "@/lib/types";

export const PRODUCTS = [
  "Kemeja PDH Organisasi",
  "Jaket Angkatan",
  "Vest",
  "Kaos",
  "Lanyard",
  "ID Card",
  "Plakat",
  "Pin",
];

export const STATUSES: Status[] = [
  "Pengajuan",
  "Diterima",
  "Produksi",
  "Selesai",
  "Dikirim Sebagian",
  "Dikirim",
];

export const PAYMENT_STATUSES: PaymentStatusLabel[] = ["Belum Bayar", "DP", "Lunas"];
