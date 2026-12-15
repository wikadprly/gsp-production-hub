import { Prisma } from "@prisma/client";
import { randomInt } from "node:crypto";
import { prisma } from "../lib/prisma";

type Db = Prisma.TransactionClient | typeof prisma;

export async function generateNextOrderCode(db: Db = prisma, attempt = 0): Promise<string> {
  const latest = await db.order.findFirst({
    where: { orderCode: { startsWith: "GSP-" } },
    orderBy: { orderCode: "desc" },
    select: { orderCode: true },
  });
  const latestNum = latest ? Number(latest.orderCode.replace(/^GSP-/i, "")) : 3000;
  // Tambah attempt untuk menghindari tabrakan saat retry setelah konflik unik.
  const base = Number.isFinite(latestNum) ? latestNum + 1 : 3001;
  const nextNum = base + attempt;
  // Fallback acak bila nomor melonjak tidak wajar (tetap 4+ digit, format GSP-XXXX).
  const safeNum = nextNum > 0 && nextNum < 100000000 ? nextNum : 3000 + randomInt(1, 9999);
  return `GSP-${String(safeNum).padStart(4, "0")}`;
}

export function isOrderCodeConflict(err: unknown): boolean {
  return (
    err instanceof Prisma.PrismaClientKnownRequestError &&
    err.code === "P2002" &&
    Array.isArray((err.meta as { target?: unknown } | undefined)?.target) &&
    ((err.meta as { target?: unknown[] }).target ?? []).includes("order_code")
  );
}

export async function withUniqueOrderCode<T>(
  fn: (orderCode: string, attempt: number) => Promise<T>,
  maxAttempts = 5,
): Promise<T> {
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const code = await generateNextOrderCode(prisma, attempt);
    try {
      return await fn(code, attempt);
    } catch (err) {
      if (isOrderCodeConflict(err) && attempt < maxAttempts - 1) continue;
      throw err;
    }
  }
  throw new Error("Gagal menghasilkan kode pesanan unik. Silakan coba lagi.");
}
