import type { Order } from "@/lib/types";

export const day = 86_400_000;
export const DEMO_TODAY = new Date("2026-11-18T12:00:00").getTime();
export const isoFromNow = (offset: number) =>
  new Date(DEMO_TODAY + offset * day).toISOString().slice(0, 10);
export const formatDate = (value: string) =>
  new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric" }).format(
    new Date(`${value}T00:00:00`),
  );
export const formatCurrency = (value: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
export const daysUntil = (value: string) =>
  Math.ceil((new Date(`${value}T23:59:00`).getTime() - DEMO_TODAY) / day);
export const initialHistory = (received: string): Order["history"] => [
  { from: null, to: "Belum Dikerjakan", at: `${received}T08:30:00` },
];
