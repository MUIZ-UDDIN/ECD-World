import "server-only";

import { prisma } from "@/lib/db";
import { CREDIT_PAYMENT_METHODS } from "@/lib/ledger";

export type CreditPaymentMethodRow = { name: string; position: number };

/** Make sure the default credit payment methods exist before reading/writing payments. */
export async function ensureCreditPaymentMethods() {
  const count = await prisma.creditPaymentMethod.count();
  if (count > 0) return;
  await prisma.creditPaymentMethod
    .createMany({
      data: CREDIT_PAYMENT_METHODS.map((name, index) => ({ name, position: index + 1 })),
      skipDuplicates: true,
    })
    .catch(() => undefined);
}

export async function getCreditPaymentMethods(): Promise<CreditPaymentMethodRow[]> {
  await ensureCreditPaymentMethods();
  return prisma.creditPaymentMethod.findMany({
    orderBy: [{ position: "asc" }, { name: "asc" }],
    select: { name: true, position: true },
  });
}

export async function getCreditPaymentMethodNames(): Promise<string[]> {
  return (await getCreditPaymentMethods()).map((row) => row.name);
}

export async function addCreditPaymentMethod(
  rawName: string,
): Promise<{ ok: boolean; error?: string; name?: string }> {
  await ensureCreditPaymentMethods();
  const name = String(rawName ?? "").trim().replace(/\s+/g, " ").slice(0, 40);
  if (name.length < 2) return { ok: false, error: "Payment method must be at least 2 characters." };
  const existing = await prisma.creditPaymentMethod.findFirst({
    where: { name: { equals: name, mode: "insensitive" } },
    select: { name: true },
  });
  if (existing) return { ok: false, error: "That payment method already exists." };
  const max = await prisma.creditPaymentMethod.aggregate({ _max: { position: true } });
  await prisma.creditPaymentMethod.create({
    data: { name, position: (max._max.position ?? 0) + 1 },
  });
  return { ok: true, name };
}

export async function removeCreditPaymentMethod(
  rawName: string,
): Promise<{ ok: boolean; error?: string }> {
  await ensureCreditPaymentMethods();
  const name = String(rawName ?? "").trim();
  if (!name) return { ok: false, error: "Missing payment method." };
  const count = await prisma.creditPaymentMethod.count();
  if (count <= 1) return { ok: false, error: "Keep at least one payment method." };
  await prisma.creditPaymentMethod.deleteMany({ where: { name } });
  return { ok: true };
}

/** Pick the canonical stored method for a raw value, falling back to the first active method. */
export function pickCreditPaymentMethod(methods: string[], rawValue: unknown): string {
  const raw = String(rawValue ?? "").trim().toLowerCase();
  if (raw) {
    const match = methods.find((name) => name.toLowerCase() === raw);
    if (match) return match;
  }
  return methods[0] ?? "Cash";
}
