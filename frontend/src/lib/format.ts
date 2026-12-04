import type { Order } from "@/lib/types";

export const day = 86_400_000;

export const todayUtcStart = () => {
  const now = new Date();
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
};

export const isoFromNow = (offset: number) =>
  new Date(todayUtcStart() + offset * day).toISOString().slice(0, 10);

export const formatDate = (value: string) => {
  if (!value) return "-";
  const normalized = value.length === 10 ? `${value}T00:00:00` : value;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(parsed);
};

export const formatDateTime = (value: string) => {
  if (!value) return "-";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(parsed);
};

export const formatCurrency = (value: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);

export const daysUntil = (value: string) => {
  if (!value) return 0;
  const iso = value.slice(0, 10);
  const target = Date.parse(`${iso}T00:00:00.000Z`);
  if (Number.isNaN(target)) return 0;
  return Math.round((target - todayUtcStart()) / day);
};

export const initialHistory = (received: string): Order["history"] => [
  { from: null, to: "Pengajuan", at: `${received}T08:30:00` },
];
