import { Prisma, PrismaClient } from "@prisma/client";
import { badRequest } from "./http-error";

type DbClient = PrismaClient | Prisma.TransactionClient;

export function normalizeCustomerName(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

export function normalizePhoneNumber(phone?: string | null): string | null {
  if (!phone) return null;
  const digits = phone.replace(/[^\d+]/g, "").replace(/^\+/, "");
  if (!digits) return null;
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  return digits;
}

export async function generateNextCustomerCode(db: DbClient): Promise<string> {
  const latest = await db.customer.findFirst({
    where: { customerCode: { startsWith: "CUST-" } },
    orderBy: { customerCode: "desc" },
    select: { customerCode: true },
  });
  const latestNum = latest ? Number(latest.customerCode.replace(/^CUST-/i, "")) : 0;
  const nextNum = Number.isFinite(latestNum) ? latestNum + 1 : Date.now() % 100000;
  return `CUST-${String(nextNum).padStart(4, "0")}`;
}

/**
 * Memastikan setiap pesanan terhubung dengan data Customer:
 * - Jika `customerId` dikirim, verifikasi keberadaan customer dan pakai record tersebut.
 * - Jika tidak, cocokkan berdasarkan nomor telepon atau `normalizedName` agar repeat order
 *   otomatis menempel pada customer yang sama.
 * - Jika belum ada, buat Customer baru secara otomatis.
 */
export async function resolveOrCreateCustomer(
  db: DbClient,
  input: {
    customerId?: string | null;
    name: string;
    phone?: string | null;
    organization?: string | null;
  },
) {
  if (input.customerId?.trim()) {
    const existingById = await db.customer.findFirst({
      where: {
        OR: [{ id: input.customerId.trim() }, { customerCode: input.customerId.trim() }],
      },
    });
    if (!existingById) {
      throw badRequest(`Data customer "${input.customerId}" tidak ditemukan.`);
    }
    // Lengkapi nomor telepon bila sebelumnya belum tersimpan
    const normPhone = normalizePhoneNumber(input.phone);
    if (normPhone && !existingById.phone) {
      return db.customer.update({
        where: { id: existingById.id },
        data: { phone: normPhone },
      });
    }
    return existingById;
  }

  const cleanName = input.name.trim().replace(/\s+/g, " ");
  const normalizedName = normalizeCustomerName(cleanName);
  const normPhone = normalizePhoneNumber(input.phone);

  if (normPhone) {
    const byPhone = await db.customer.findFirst({
      where: { phone: normPhone },
    });
    if (byPhone) return byPhone;
  }

  const byName = await db.customer.findFirst({
    where: { normalizedName },
  });
  if (byName) {
    if (normPhone && !byName.phone) {
      return db.customer.update({
        where: { id: byName.id },
        data: { phone: normPhone },
      });
    }
    return byName;
  }

  const customerCode = await generateNextCustomerCode(db);
  return db.customer.create({
    data: {
      customerCode,
      name: cleanName,
      normalizedName,
      organization: input.organization?.trim() || null,
      phone: normPhone,
    },
  });
}
