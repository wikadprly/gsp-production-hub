import test from "node:test";
import assert from "node:assert/strict";
import { Prisma } from "@prisma/client";
import { generateNextOrderCode, isOrderCodeConflict } from "./order-code";

function fakeDb(codes: (string | null)[]) {
  let i = 0;
  return {
    order: {
      findFirst: async () => {
        const code = codes[Math.min(i++, codes.length - 1)];
        return code ? { orderCode: code } : null;
      },
    },
  } as unknown as Prisma.TransactionClient;
}

test("generateNextOrderCode increments from latest GSP code", async () => {
  const code = await generateNextOrderCode(fakeDb(["GSP-1048"]));
  assert.equal(code, "GSP-1049");
});

test("generateNextOrderCode pads to 4 digits and handles empty", async () => {
  assert.equal(await generateNextOrderCode(fakeDb([null])), "GSP-3001");
});

test("generateNextOrderCode applies attempt offset for retry after conflict", async () => {
  const code = await generateNextOrderCode(fakeDb(["GSP-1048"]), 2);
  assert.equal(code, "GSP-1051");
});

test("isOrderCodeConflict detects unique order_code P2002", () => {
  const err = new Prisma.PrismaClientKnownRequestError("Unique", {
    code: "P2002",
    clientVersion: "test",
    meta: { target: ["order_code"] },
  } as any);
  assert.equal(isOrderCodeConflict(err), true);
});

test("isOrderCodeConflict ignores other P2002 targets", () => {
  const err = new Prisma.PrismaClientKnownRequestError("Unique", {
    code: "P2002",
    clientVersion: "test",
    meta: { target: ["email"] },
  } as any);
  assert.equal(isOrderCodeConflict(err), false);
});
