import test from "node:test";
import assert from "node:assert/strict";
import { OrderStatus, PaymentStatus } from "@prisma/client";
import { getMaxShippableQty, validateDetailRowsSync, validateManualStatusTransition } from "./order-rules";

const base = {
  status: OrderStatus.PENGAJUAN,
  customerName: "Budi",
  productId: "p1",
  quantity: 10,
  unitPrice: 50000,
  receivedAt: new Date("2026-01-01"),
  deadlineAt: new Date("2026-01-10"),
  paymentStatus: PaymentStatus.DP,
  designUrl: "https://drive.google.com/file/d/x",
  shippedQty: 0,
  items: [] as Array<{ recipientName: string; size: string; isCompleted: boolean }>,
};

test("validateDetailRowsSync rejects mismatched count", () => {
  const err = validateDetailRowsSync(2, [{ name: "A", size: "M" }]);
  assert.match(err ?? "", /belum sesuai/);
});

test("validateManualStatusTransition blocks skip step", () => {
  const err = validateManualStatusTransition(base, OrderStatus.PRODUKSI);
  assert.match(err ?? "", /berurutan/);
});

test("validateManualStatusTransition requires DP/Lunas before DITERIMA", () => {
  const err = validateManualStatusTransition({ ...base, paymentStatus: PaymentStatus.BELUM_BAYAR }, OrderStatus.DITERIMA);
  assert.match(err ?? "", /pembayaran/);
});

test("validateManualStatusTransition allows PENGAJUAN -> DITERIMA when valid", () => {
  const err = validateManualStatusTransition(base, OrderStatus.DITERIMA);
  assert.equal(err, null);
});

test("validateManualStatusTransition requires full details before PRODUKSI", () => {
  const err = validateManualStatusTransition({ ...base, status: OrderStatus.DITERIMA }, OrderStatus.PRODUKSI);
  assert.match(err ?? "", /Rincian/);
});

test("validateManualStatusTransition allows PRODUKSI -> SELESAI when all completed", () => {
  const items = Array.from({ length: 10 }, (_, i) => ({ recipientName: `P${i}`, size: "M", isCompleted: true }));
  const err = validateManualStatusTransition({ ...base, status: OrderStatus.PRODUKSI, items }, OrderStatus.SELESAI);
  assert.equal(err, null);
});

test("getMaxShippableQty blocks before production", () => {
  const r = getMaxShippableQty({ status: OrderStatus.DITERIMA, quantity: 10, shippedQty: 0, items: [] });
  assert.equal(r.maxShippable, 0);
  assert.match(r.reason ?? "", /belum masuk tahap produksi/);
});

test("getMaxShippableQty limits to completed-produced minus shipped", () => {
  const items = [
    { isCompleted: true }, { isCompleted: true }, { isCompleted: false },
  ];
  const r = getMaxShippableQty({ status: OrderStatus.PRODUKSI, quantity: 3, shippedQty: 1, items });
  assert.equal(r.producedCount, 2);
  assert.equal(r.maxShippable, 1); // 2 produced - 1 shipped
});
